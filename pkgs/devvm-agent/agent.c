/* carlos-devvm-agent: give the host a login shell over a stream socket.
 *
 * One shell per connection. Frames are: 1 byte type, 4-byte big-endian length,
 * payload. See README.md for the wire protocol.
 */
#define _GNU_SOURCE
#include <errno.h>
#include <fcntl.h>
#include <linux/vm_sockets.h>
#include <poll.h>
#include <pty.h>
#include <signal.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/ioctl.h>
#include <sys/socket.h>
#include <sys/stat.h>
#include <sys/types.h>
#include <sys/un.h>
#include <sys/wait.h>
#include <unistd.h>

#define MAX_PAYLOAD (1u << 20)
#define DEFAULT_PATH "/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin"

enum { FRAME_OPEN = 1, FRAME_INPUT = 2, FRAME_OUTPUT = 2, FRAME_RESIZE = 3, FRAME_EXIT = 4 };

struct conn {
    int fd;                 /* host socket */
    int master;             /* pty master, -1 until OPEN */
    pid_t shell;            /* shell process, 0 until OPEN */
    const char *shell_path;
    int opened;
    struct winsize ws;

    /* partially received frame */
    unsigned char hdr[5];
    size_t hdr_have;
    unsigned char *payload;
    uint32_t plen;
    size_t phave;
    int ftype;
};

static void die(const char *what)
{
    perror(what);
    exit(1);
}

static void set_nonblock(int fd)
{
    int flags = fcntl(fd, F_GETFL);
    if (flags < 0 || fcntl(fd, F_SETFL, flags | O_NONBLOCK) < 0)
        die("fcntl");
}

/* Write the whole buffer, waiting for the peer when the socket or pty is full. */
static int write_all(int fd, const void *buf, size_t len)
{
    const unsigned char *p = buf;
    while (len) {
        ssize_t n = write(fd, p, len);
        if (n < 0) {
            if (errno == EINTR)
                continue;
            if (errno == EAGAIN || errno == EWOULDBLOCK) {
                struct pollfd pf = { .fd = fd, .events = POLLOUT };
                int r;
                do {
                    r = poll(&pf, 1, -1);
                } while (r < 0 && errno == EINTR);
                if (r < 0)
                    return -1;
                continue;
            }
            return -1;
        }
        if (n == 0)
            return -1;
        p += n;
        len -= (size_t)n;
    }
    return 0;
}

static int send_frame(int fd, unsigned char type, const void *payload, size_t len)
{
    unsigned char hdr[5];
    hdr[0] = type;
    hdr[1] = (unsigned char)(len >> 24);
    hdr[2] = (unsigned char)(len >> 16);
    hdr[3] = (unsigned char)(len >> 8);
    hdr[4] = (unsigned char)len;
    if (write_all(fd, hdr, sizeof hdr) < 0)
        return -1;
    if (len && write_all(fd, payload, len) < 0)
        return -1;
    return 0;
}

static void child_exec(const char *shell)
{
    const char *home = getenv("HOME");
    if (!home || !*home) {
        home = "/root";
        setenv("HOME", home, 1);
    }
    if (!getenv("PATH"))
        setenv("PATH", DEFAULT_PATH, 1);
    setenv("TERM", "xterm-256color", 1);

    if (chdir(home) < 0 && chdir("/") < 0)
        _exit(127);

    /* A leading dash in argv[0] plus -l makes the shell a login shell. */
    const char *base = strrchr(shell, '/');
    base = base ? base + 1 : shell;
    char av0[256];
    snprintf(av0, sizeof av0, "-%s", base);
    execl(shell, av0, "-l", (char *)NULL);
    dprintf(2, "carlos-devvm-agent: exec %s: %s\n", shell, strerror(errno));
    _exit(127);
}

static int parse_size(const unsigned char *p, uint32_t len, int *cols, int *rows)
{
    char tmp[64];
    if (len >= sizeof tmp)
        return -1;
    memcpy(tmp, p, len);
    tmp[len] = '\0';
    if (sscanf(tmp, "%d %d", cols, rows) != 2 || *cols <= 0 || *rows <= 0)
        return -1;
    return 0;
}

static int handle_open(struct conn *c)
{
    int cols, rows;
    if (parse_size(c->payload, c->plen, &cols, &rows) < 0)
        return -1;

    struct winsize ws;
    memset(&ws, 0, sizeof ws);
    ws.ws_col = (unsigned short)cols;
    ws.ws_row = (unsigned short)rows;

    int master;
    pid_t pid = forkpty(&master, NULL, NULL, &ws);
    if (pid < 0)
        return -1;
    if (pid == 0) {
        close(c->fd);
        child_exec(c->shell_path);
    }

    c->master = master;
    c->shell = pid;
    c->ws = ws;
    c->opened = 1;
    set_nonblock(master);
    return 0;
}

static int handle_frame(struct conn *c)
{
    if (c->ftype == FRAME_OPEN) {
        if (c->opened)          /* OPEN must be the first frame, once */
            return -1;
        return handle_open(c);
    }
    if (!c->opened)
        return -1;

    if (c->ftype == FRAME_INPUT) {
        /* If the shell is gone the pty write fails with EIO; let the drain
         * path find that out rather than dropping the connection here. */
        if (c->master >= 0 && c->plen)
            (void)write_all(c->master, c->payload, c->plen);
        return 0;
    }
    if (c->ftype == FRAME_RESIZE) {
        int cols, rows;
        if (parse_size(c->payload, c->plen, &cols, &rows) < 0)
            return -1;
        c->ws.ws_col = (unsigned short)cols;
        c->ws.ws_row = (unsigned short)rows;
        if (c->master >= 0 && ioctl(c->master, TIOCSWINSZ, &c->ws) < 0)
            return -1;
        return 0;
    }
    return -1;
}

/* Add bytes received from the host to the frame parser; dispatch complete
 * frames. Returns -1 on a protocol error or an unsupported frame. */
static int feed(struct conn *c, const unsigned char *buf, size_t n)
{
    size_t i = 0;
    while (i < n) {
        if (c->hdr_have < sizeof c->hdr) {
            size_t k = sizeof c->hdr - c->hdr_have;
            if (k > n - i)
                k = n - i;
            memcpy(c->hdr + c->hdr_have, buf + i, k);
            c->hdr_have += k;
            i += k;
            if (c->hdr_have < sizeof c->hdr)
                break;

            c->ftype = c->hdr[0];
            c->plen = ((uint32_t)c->hdr[1] << 24) | ((uint32_t)c->hdr[2] << 16) |
                      ((uint32_t)c->hdr[3] << 8) | (uint32_t)c->hdr[4];
            if (c->plen > MAX_PAYLOAD)
                return -1;
            if (!c->opened && c->ftype != FRAME_OPEN)
                return -1;
            if (c->ftype != FRAME_OPEN && c->ftype != FRAME_INPUT &&
                c->ftype != FRAME_RESIZE)
                return -1;

            free(c->payload);
            c->payload = NULL;
            c->phave = 0;
            if (c->plen) {
                c->payload = malloc(c->plen);
                if (!c->payload)
                    return -1;
            }
        }

        size_t need = c->plen - c->phave;
        size_t k = need < (n - i) ? need : (n - i);
        if (k) {
            memcpy(c->payload + c->phave, buf + i, k);
            c->phave += k;
            i += k;
        }
        if (c->phave < c->plen)
            break;

        if (handle_frame(c) < 0)
            return -1;
        c->hdr_have = 0;
        free(c->payload);
        c->payload = NULL;
        c->plen = 0;
        c->phave = 0;
    }
    return 0;
}

static void handle_conn(int fd, const char *shell_path)
{
    struct conn c;
    memset(&c, 0, sizeof c);
    c.fd = fd;
    c.master = -1;
    c.shell_path = shell_path;
    set_nonblock(fd);

    unsigned char buf[65536];
    int host_open = 1, master_done = 0, exited = 0, status = 0;

    while (!(exited && master_done)) {
        struct pollfd pfd[2];
        int nf = 1;
        pfd[0].fd = fd;
        pfd[0].events = POLLIN;
        pfd[0].revents = 0;
        if (c.master >= 0) {
            pfd[1].fd = c.master;
            pfd[1].events = POLLIN;
            pfd[1].revents = 0;
            nf = 2;
        }

        int r = poll(pfd, (nfds_t)nf, 200);
        if (r < 0) {
            if (errno == EINTR)
                continue;
            break;
        }
        if (c.shell > 0 && !exited) {
            pid_t w = waitpid(c.shell, &status, WNOHANG);
            if (w == c.shell)
                exited = 1;
        }
        if (r == 0)
            continue;

        if (pfd[0].revents & (POLLIN | POLLHUP | POLLERR)) {
            ssize_t n = recv(fd, buf, sizeof buf, 0);
            if (n > 0) {
                if (feed(&c, buf, (size_t)n) < 0)
                    host_open = 0;
            } else if (n == 0) {
                host_open = 0;
            } else if (errno != EAGAIN && errno != EWOULDBLOCK && errno != EINTR) {
                host_open = 0;
            }
        }

        if (c.master >= 0 && (pfd[1].revents & (POLLIN | POLLHUP | POLLERR))) {
            ssize_t n = read(c.master, buf, sizeof buf);
            if (n > 0) {
                if (send_frame(fd, FRAME_OUTPUT, buf, (size_t)n) < 0)
                    host_open = 0;
            } else if (n == 0) {
                master_done = 1;
            } else if (errno == EIO) {
                master_done = 1;
            } else if (errno != EAGAIN && errno != EWOULDBLOCK && errno != EINTR) {
                master_done = 1;
            }
            if (master_done) {
                close(c.master);
                c.master = -1;
            }
        }

        if (!host_open)
            break;
    }

    if (!host_open && !exited && c.shell > 0)
        kill(-c.shell, SIGHUP);

    if (host_open && exited && master_done) {
        char sbuf[32];
        int sl = snprintf(sbuf, sizeof sbuf, "%d",
                          WIFSIGNALED(status) ? 128 + WTERMSIG(status)
                                              : WEXITSTATUS(status));
        if (sl > 0)
            (void)send_frame(fd, FRAME_EXIT, sbuf, (size_t)sl);
    }

    if (c.master >= 0)
        close(c.master);
    if (c.shell > 0 && !exited)
        waitpid(c.shell, &status, 0);
    close(fd);
    free(c.payload);
}

static void reap_children(int sig)
{
    (void)sig;
    int status;
    while (waitpid(-1, &status, WNOHANG) > 0)
        ;
}

static int listen_vsock(const char *port)
{
    char *end;
    unsigned long p = strtoul(port, &end, 10);
    if (*port == '\0' || *end != '\0' || p == 0 || p > 0xffffffffUL) {
        fprintf(stderr, "carlos-devvm-agent: bad vsock port %s\n", port);
        exit(1);
    }

    int fd = socket(AF_VSOCK, SOCK_STREAM, 0);
    if (fd < 0)
        die("socket(AF_VSOCK)");

    int one = 1;
    (void)setsockopt(fd, SOL_SOCKET, SO_REUSEADDR, &one, sizeof one);

    struct sockaddr_vm sa;
    memset(&sa, 0, sizeof sa);
    sa.svm_family = AF_VSOCK;
    sa.svm_cid = VMADDR_CID_ANY;
    sa.svm_port = (unsigned int)p;
    if (bind(fd, (struct sockaddr *)&sa, sizeof sa) < 0)
        die("bind(AF_VSOCK)");
    if (listen(fd, 16) < 0)
        die("listen");
    return fd;
}

static int listen_unix(const char *path)
{
    int fd = socket(AF_UNIX, SOCK_STREAM, 0);
    if (fd < 0)
        die("socket(AF_UNIX)");

    struct sockaddr_un sa;
    memset(&sa, 0, sizeof sa);
    sa.sun_family = AF_UNIX;
    if (strlen(path) >= sizeof sa.sun_path) {
        fprintf(stderr, "carlos-devvm-agent: unix path too long\n");
        exit(1);
    }
    strcpy(sa.sun_path, path);
    if (unlink(path) < 0 && errno != ENOENT)
        die("unlink");
    if (bind(fd, (struct sockaddr *)&sa, sizeof sa) < 0)
        die("bind(AF_UNIX)");
    if (chmod(path, 0660) < 0)
        die("chmod");
    if (listen(fd, 16) < 0)
        die("listen");
    return fd;
}

int main(int argc, char **argv)
{
    const char *vsock_port = NULL;
    const char *unix_path = NULL;
    const char *shell = NULL;

    for (int i = 1; i < argc; i++) {
        if (!strcmp(argv[i], "--vsock") && i + 1 < argc) {
            vsock_port = argv[++i];
        } else if (!strcmp(argv[i], "--unix") && i + 1 < argc) {
            unix_path = argv[++i];
        } else if (!strcmp(argv[i], "--shell") && i + 1 < argc) {
            shell = argv[++i];
        } else {
            fprintf(stderr,
                    "usage: carlos-devvm-agent (--vsock PORT | --unix PATH) "
                    "[--shell PATH]\n");
            return 2;
        }
    }
    if ((vsock_port == NULL) == (unix_path == NULL)) {
        fprintf(stderr,
                "usage: carlos-devvm-agent (--vsock PORT | --unix PATH) "
                "[--shell PATH]\n");
        return 2;
    }
    if (!shell) {
        const char *s = getenv("SHELL");
        shell = (s && *s) ? s : "/bin/sh";
    }

    struct sigaction sa;
    memset(&sa, 0, sizeof sa);
    sa.sa_handler = reap_children;
    sigemptyset(&sa.sa_mask);
    sa.sa_flags = SA_RESTART | SA_NOCLDSTOP;
    if (sigaction(SIGCHLD, &sa, NULL) < 0)
        die("sigaction");
    signal(SIGPIPE, SIG_IGN);

    int listener = vsock_port ? listen_vsock(vsock_port) : listen_unix(unix_path);

    for (;;) {
        int cfd = accept(listener, NULL, NULL);
        if (cfd < 0) {
            if (errno == EINTR)
                continue;
            /* A client's error must never bring the listener down. */
            perror("accept");
            continue;
        }

        pid_t pid = fork();
        if (pid < 0) {
            perror("fork");
            close(cfd);
            continue;
        }
        if (pid == 0) {
            close(listener);
            /* Connection children reap their own shell; the parent reaps us. */
            signal(SIGCHLD, SIG_DFL);
            handle_conn(cfd, shell);
            _exit(0);
        }
        close(cfd);
    }
}
