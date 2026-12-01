/* carlos-pin-prompt: answer systemd's ask-password questions on the framebuffer.
 *
 * The initrd asks systemd-cryptsetup for the data partition's PIN (or a recovery
 * key).  systemd's own agents only talk to /dev/console, which is not what the
 * machine shows, so this program watches /run/systemd/ask-password, draws the
 * question on /dev/fb0, reads a keyboard from evdev and sends the answer back
 * over the AF_UNIX datagram socket named in the question.
 *
 * Only libc and Linux headers are used.
 */
#ifndef _GNU_SOURCE
#define _GNU_SOURCE
#endif
#include <dirent.h>
#include <errno.h>
#include <fcntl.h>
#include <limits.h>
#include <linux/fb.h>
#include <linux/input.h>
#include <linux/kd.h>
#include <poll.h>
#include <signal.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/inotify.h>
#include <sys/ioctl.h>
#include <sys/mman.h>
#include <sys/socket.h>
#include <sys/stat.h>
#include <sys/types.h>
#include <sys/un.h>
#include <time.h>
#include <unistd.h>

#ifndef PATH_MAX
#define PATH_MAX 4096
#endif

#define MAX_SECRET 256
#define MAX_MESSAGE 512
#define MAX_FIELD 256
#define PSF2_MAGIC 0x864ab572u

/* carlOS dark theme */
static const uint8_t COL_BG[3] = { 0x0c, 0x0e, 0x15 };
static const uint8_t COL_TITLE[3] = { 0xee, 0xf0, 0xf4 };
static const uint8_t COL_MESSAGE[3] = { 0x9c, 0xa3, 0xaf };
static const uint8_t COL_HINT[3] = { 0x6b, 0x72, 0x80 };
static const uint8_t COL_ERROR[3] = { 0xe5, 0x48, 0x4d };
static const uint8_t COL_FIELD[3] = { 0x10, 0x12, 0x18 };
static const uint8_t COL_ACCENT[3] = { 0x2d, 0x7d, 0xff };
static const uint8_t COL_DOT[3] = { 0xee, 0xf0, 0xf4 };

static volatile sig_atomic_t g_stop;
/* --verbose: each decision on standard error (the journal, in the initrd). */
static int g_verbose;
#define LOG(...) do { if (g_verbose) { fprintf(stderr, "carlos-pin-prompt: " __VA_ARGS__); fputc('\n', stderr); } } while (0)

struct fb {
    int fd;
    int is_file;
    /* A device is drawn in memory of our own and written to it whole (fb_flush). */
    int shadow;
    void *mem;
    size_t maplen;
    unsigned int w, h, bpp;
    size_t line_length;
    unsigned int r_off, r_len, g_off, g_len, b_off, b_len;
};

struct font {
    unsigned char *data;
    size_t size;
    unsigned int headersize, length, charsize, height, width;
    int loaded;
};

struct question {
    char path[PATH_MAX];
    char socket[PATH_MAX];
    char message[MAX_MESSAGE];
    char icon[256];
    char id[256];
    pid_t pid;
    long long not_after;    /* CLOCK_MONOTONIC microseconds, 0 = none */
    int echo;
    int accept_cached;
    int has_socket;
    int answered;
    int error;              /* show the wrong-answer line */
    int present;            /* file still in the ask directory */
    struct timespec mtime;
    unsigned long seq;
};

struct app {
    struct fb fb;
    struct font font;

    const char *ask_dir;
    const char *input_dir;
    const char *tty_path;
    const char *font_path;
    const char *snapshot;
    const char *fb_path;
    const char *geometry;

    int tty_fd;
    int tty_graphics;
    int ask_ifd;
    int input_ifd;
    int keys_stdin;
    int stdin_fd;
    int once;
    int sock;
    int snapshot_on;
    int shown;
    int grabbed;

    struct question **q;
    size_t nq, capq;
    unsigned long seq;

    struct question *current;
    char typed[MAX_SECRET + 1];
    int typed_len;

    char last_id[256];
    char last_msg[MAX_MESSAGE];
    long long last_answer_us;
    int have_last_answer;

    int *ifds;
    size_t nifds, capifds;
};

/* ------------------------------------------------------------------ util */

static void die(const char *what)
{
    fprintf(stderr, "carlos-pin-prompt: %s: %s\n", what, strerror(errno));
    exit(1);
}

static void *xmalloc(size_t n)
{
    void *p = malloc(n ? n : 1);
    if (!p)
        die("malloc");
    return p;
}

static void *xrealloc(void *p, size_t n)
{
    void *r = realloc(p, n ? n : 1);
    if (!r)
        die("realloc");
    return r;
}

static void copy_str(char *dst, size_t n, const char *src)
{
    size_t l;
    if (n == 0)
        return;
    l = strlen(src);
    if (l >= n)
        l = n - 1;
    memcpy(dst, src, l);
    dst[l] = '\0';
}

static long long mono_us(void)
{
    struct timespec ts;
    if (clock_gettime(CLOCK_MONOTONIC, &ts) < 0)
        die("clock_gettime");
    return (long long)ts.tv_sec * 1000000LL + ts.tv_nsec / 1000;
}

static void wipe_secret(struct app *a)
{
    explicit_bzero(a->typed, sizeof(a->typed));
    a->typed_len = 0;
}

/* ------------------------------------------------------------------ fb */

static unsigned int extract_channel(unsigned int v, unsigned int off,
                                    unsigned int len)
{
    unsigned int max, c;
    if (len == 0)
        return 0;
    max = (1u << len) - 1u;
    c = (v >> off) & max;
    return (c * 255u + max / 2u) / max;
}

static uint32_t pack_color(const struct fb *fb, const uint8_t rgb[3])
{
    unsigned int r, g, b;

    /* Scale an 8-bit value down to the channel width, then shift into place. */
#define CH(byte, off, len)                                              \
    ((len) ? ((((unsigned int)(byte) * (((1u << (len)) - 1u)) + 127u) / 255u) << (off)) : 0u)
    r = CH(rgb[0], fb->r_off, fb->r_len);
    g = CH(rgb[1], fb->g_off, fb->g_len);
    b = CH(rgb[2], fb->b_off, fb->b_len);
#undef CH
    return (uint32_t)(r | g | b);
}

static unsigned char *fb_pixel(const struct fb *fb, unsigned int x,
                               unsigned int y)
{
    return (unsigned char *)fb->mem + (size_t)y * fb->line_length +
           (size_t)x * (fb->bpp / 8);
}

static void put_pixel(const struct fb *fb, int x, int y, uint32_t color)
{
    unsigned char *p;
    if (x < 0 || y < 0 || (unsigned int)x >= fb->w ||
        (unsigned int)y >= fb->h || !fb->mem)
        return;
    p = fb_pixel(fb, (unsigned int)x, (unsigned int)y);
    if (fb->bpp == 32) {
        uint32_t v = color;
        memcpy(p, &v, sizeof(v));
    } else if (fb->bpp == 16) {
        uint16_t v = (uint16_t)color;
        memcpy(p, &v, sizeof(v));
    }
}

static void fill_rect(const struct fb *fb, int x, int y, int w, int h,
                      uint32_t color)
{
    int yy, xx;
    if (w <= 0 || h <= 0)
        return;
    for (yy = y; yy < y + h; yy++) {
        if (yy < 0 || (unsigned int)yy >= fb->h)
            continue;
        for (xx = x; xx < x + w; xx++) {
            if (xx < 0 || (unsigned int)xx >= fb->w)
                continue;
            put_pixel(fb, xx, yy, color);
        }
    }
}

static void fill_circle(const struct fb *fb, int cx, int cy, int r,
                        uint32_t color)
{
    int dy, dx;
    for (dy = -r; dy <= r; dy++) {
        for (dx = -r; dx <= r; dx++) {
            if (dx * dx + dy * dy <= r * r)
                put_pixel(fb, cx + dx, cy + dy, color);
        }
    }
}

static void fb_read_rgb(const struct fb *fb, unsigned int x, unsigned int y,
                        uint8_t out[3])
{
    const unsigned char *p = fb_pixel(fb, x, y);
    unsigned int v;
    if (fb->bpp == 32) {
        uint32_t t;
        memcpy(&t, p, sizeof(t));
        v = t;
    } else {
        uint16_t t;
        memcpy(&t, p, sizeof(t));
        v = t;
    }
    out[0] = (uint8_t)extract_channel(v, fb->r_off, fb->r_len);
    out[1] = (uint8_t)extract_channel(v, fb->g_off, fb->g_len);
    out[2] = (uint8_t)extract_channel(v, fb->b_off, fb->b_len);
}

static void fb_flush(struct app *a);

/* The end of every frame: to the screen, and to --snapshot when asked. */
static void write_snapshot(struct app *a)
{
    fb_flush(a);
    FILE *f;
    unsigned int y, x;
    if (!a->snapshot_on || !a->snapshot || !a->fb.mem)
        return;
    f = fopen(a->snapshot, "wb");
    if (!f) {
        fprintf(stderr, "carlos-pin-prompt: snapshot %s: %s\n",
                a->snapshot, strerror(errno));
        a->snapshot_on = 0;
        return;
    }
    fprintf(f, "P6\n%u %u\n255\n", a->fb.w, a->fb.h);
    for (y = 0; y < a->fb.h; y++) {
        for (x = 0; x < a->fb.w; x++) {
            uint8_t rgb[3];
            fb_read_rgb(&a->fb, x, y, rgb);
            fwrite(rgb, 1, 3, f);
        }
    }
    fclose(f);
}

static void fb_open(struct app *a)
{
    struct stat st;
    struct fb_var_screeninfo var;
    struct fb_fix_screeninfo fix;
    size_t size;

    memset(&a->fb, 0, sizeof(a->fb));
    a->fb.fd = -1;

    if (stat(a->fb_path, &st) < 0) {
        if (errno == ENOENT && a->geometry)
            memset(&st, 0, sizeof(st));
        else
            die(a->fb_path);
    }
    a->fb.is_file = S_ISREG(st.st_mode) || (st.st_mode == 0 && a->geometry);

    if (a->fb.is_file) {
        unsigned int w, h;
        if (!a->geometry ||
            sscanf(a->geometry, "%ux%u", &w, &h) != 2 || w == 0 || h == 0) {
            fprintf(stderr, "carlos-pin-prompt: a regular --fb needs --fb-geometry WxH\n");
            exit(1);
        }
        a->fb.fd = open(a->fb_path, O_RDWR | O_CREAT, 0644);
        if (a->fb.fd < 0)
            die(a->fb_path);
        a->fb.w = w;
        a->fb.h = h;
        a->fb.bpp = 32;
        a->fb.line_length = (size_t)w * 4;
        a->fb.r_off = 16;
        a->fb.r_len = 8;
        a->fb.g_off = 8;
        a->fb.g_len = 8;
        a->fb.b_off = 0;
        a->fb.b_len = 8;
        size = a->fb.line_length * h;
        if (ftruncate(a->fb.fd, (off_t)size) < 0)
            die("ftruncate");
        a->fb.mem = mmap(NULL, size, PROT_READ | PROT_WRITE, MAP_SHARED,
                         a->fb.fd, 0);
        if (a->fb.mem == MAP_FAILED)
            die("mmap");
        a->fb.maplen = size;
        return;
    }

    a->fb.fd = open(a->fb_path, O_RDWR);
    if (a->fb.fd < 0)
        die(a->fb_path);
    if (ioctl(a->fb.fd, FBIOGET_VSCREENINFO, &var) < 0)
        die("FBIOGET_VSCREENINFO");
    if (ioctl(a->fb.fd, FBIOGET_FSCREENINFO, &fix) < 0)
        die("FBIOGET_FSCREENINFO");

    a->fb.w = var.xres;
    a->fb.h = var.yres;
    a->fb.bpp = var.bits_per_pixel;
    a->fb.r_off = var.red.offset;
    a->fb.r_len = var.red.length;
    a->fb.g_off = var.green.offset;
    a->fb.g_len = var.green.length;
    a->fb.b_off = var.blue.offset;
    a->fb.b_len = var.blue.length;
    a->fb.line_length = fix.line_length;

    if (a->fb.bpp != 16 && a->fb.bpp != 32) {
        fprintf(stderr, "carlos-pin-prompt: %u bpp is not supported (16 or 32)\n",
                a->fb.bpp);
        exit(1);
    }
    /* Not mmap: a DRM driver's emulated fbdev (virtio-gpu's, say) copies to the screen what a
     * write() marks as changed, and stores through a mapping were never shown. */
    size = a->fb.line_length * a->fb.h;
    a->fb.mem = calloc(1, size);
    if (!a->fb.mem)
        die("calloc");
    a->fb.shadow = 1;
    a->fb.maplen = size;
}

/* A finished frame to the device. */
static void fb_flush(struct app *a)
{
    const unsigned char *p = a->fb.mem;
    size_t done = 0;
    if (!a->fb.shadow)
        return;
    while (done < a->fb.maplen) {
        ssize_t n = pwrite(a->fb.fd, p + done, a->fb.maplen - done, (off_t)done);
        if (n < 0) {
            if (errno == EINTR)
                continue;
            fprintf(stderr, "carlos-pin-prompt: write %s: %s\n", a->fb_path, strerror(errno));
            return;
        }
        if (n == 0)
            return;
        done += (size_t)n;
    }
}

static void fb_close(struct fb *fb)
{
    if (fb->shadow)
        free(fb->mem);
    else if (fb->mem && fb->mem != MAP_FAILED)
        munmap(fb->mem, fb->maplen);
    fb->mem = NULL;
    if (fb->fd >= 0)
        close(fb->fd);
    fb->fd = -1;
}

/* ------------------------------------------------------------------ font */

static void font_load(struct app *a, const char *path)
{
    int fd;
    struct stat st;
    ssize_t got;
    size_t done = 0;
    const unsigned char *p;

    memset(&a->font, 0, sizeof(a->font));
    if (!path)
        return;
    fd = open(path, O_RDONLY);
    if (fd < 0) {
        fprintf(stderr, "carlos-pin-prompt: font %s: %s\n", path,
                strerror(errno));
        return;
    }
    if (fstat(fd, &st) < 0 || st.st_size < 32) {
        fprintf(stderr, "carlos-pin-prompt: font %s: too small\n", path);
        close(fd);
        return;
    }
    a->font.size = (size_t)st.st_size;
    a->font.data = xmalloc(a->font.size);
    while (done < a->font.size) {
        got = read(fd, a->font.data + done, a->font.size - done);
        if (got < 0) {
            if (errno == EINTR)
                continue;
            fprintf(stderr, "carlos-pin-prompt: font read: %s\n",
                    strerror(errno));
            free(a->font.data);
            memset(&a->font, 0, sizeof(a->font));
            close(fd);
            return;
        }
        if (got == 0)
            break;
        done += (size_t)got;
    }
    close(fd);
    if (done < 32) {
        free(a->font.data);
        memset(&a->font, 0, sizeof(a->font));
        return;
    }

    p = a->font.data;
    {
        uint32_t hdr[8];
        memcpy(hdr, p, sizeof(hdr));
        if (hdr[0] != PSF2_MAGIC) {
            fprintf(stderr, "carlos-pin-prompt: %s is not a PSF2 font\n", path);
            free(a->font.data);
            memset(&a->font, 0, sizeof(a->font));
            return;
        }
        a->font.headersize = hdr[2];
        a->font.length = hdr[4];
        a->font.charsize = hdr[5];
        a->font.height = hdr[6];
        a->font.width = hdr[7];
    }
    if (a->font.headersize > a->font.size || a->font.width == 0 ||
        a->font.height == 0 || a->font.charsize <
            ((a->font.height * ((a->font.width + 7) / 8)))) {
        fprintf(stderr, "carlos-pin-prompt: %s has a bad PSF2 header\n", path);
        free(a->font.data);
        memset(&a->font, 0, sizeof(a->font));
        return;
    }
    a->font.loaded = 1;
}

static void font_free(struct font *f)
{
    free(f->data);
    memset(f, 0, sizeof(*f));
}

static int text_width(const struct app *a, const char *s, int scale)
{
    if (!a->font.loaded)
        return 0;
    return (int)strlen(s) * (int)a->font.width * scale;
}

static void draw_text(struct app *a, int x, int y, int scale,
                      const uint8_t rgb[3], const char *s)
{
    uint32_t color;
    size_t i;
    unsigned int gy, gx;
    unsigned int bytes_per_row;
    const unsigned char *data = a->font.data + a->font.headersize;

    if (!a->font.loaded)
        return;
    color = pack_color(&a->fb, rgb);
    bytes_per_row = (a->font.width + 7) / 8;

    for (i = 0; s[i] != '\0'; i++) {
        unsigned int idx = (unsigned char)s[i];
        const unsigned char *glyph;
        if (idx >= a->font.length)
            continue;
        glyph = data + (size_t)idx * a->font.charsize;
        for (gy = 0; gy < a->font.height; gy++) {
            const unsigned char *row = glyph + gy * bytes_per_row;
            for (gx = 0; gx < a->font.width; gx++) {
                unsigned int bit = gx % 8;
                if (row[gx / 8] & (1u << (7 - bit)))
                    fill_rect(&a->fb, x + (int)(i * a->font.width + gx) * scale,
                              y + (int)gy * scale, scale, scale, color);
            }
        }
    }
}

static void draw_text_centered(struct app *a, int y, int scale,
                               const uint8_t rgb[3], const char *s)
{
    int w = text_width(a, s, scale);
    int x = ((int)a->fb.w - w) / 2;
    draw_text(a, x, y, scale, rgb, s);
}

/* ------------------------------------------------------------------ draw */

static const char *friendly_message(const char *msg)
{
    if (strstr(msg, "recovery key"))
        return "Enter your recovery key";
    if (strstr(msg, "PIN"))
        return "Enter your PIN to unlock this machine";
    return msg;
}

static void render(struct app *a)
{
    struct fb *fb = &a->fb;
    uint32_t bg;
    int S, title_scale, text_scale, fh, gap;
    int title_h, text_h, field_w, field_h, radius, cell, padding, cols, rows;
    int err_h = 0, total, y, field_y, i;
    const char *msg;
    int field_x;

    bg = pack_color(fb, COL_BG);
    fill_rect(fb, 0, 0, (int)fb->w, (int)fb->h, bg);

    if (!a->current) {
        write_snapshot(a);
        return;
    }

    S = (int)fb->h / 1080;
    if (S < 1)
        S = 1;
    title_scale = 3 * S;
    text_scale = S;

    fh = a->font.loaded ? (int)a->font.height : 8;
    text_h = fh * text_scale;
    title_h = fh * title_scale;
    gap = text_h;

    msg = friendly_message(a->current->message);

    /* The field is half the screen wide, with dots that wrap if there are
     * many characters (a recovery key), and that shrink if the block would
     * otherwise not fit vertically. */
    field_w = (int)fb->w / 2;
    if (field_w < 320 * S)
        field_w = 320 * S;
    if (field_w > (int)fb->w - 80 * S)
        field_w = (int)fb->w - 80 * S;
    if (field_w < 40 * S)
        field_w = 40 * S;

    radius = text_h / 4;
    if (radius < 3 * S)
        radius = 3 * S;
    for (;;) {
        cell = 3 * radius;
        padding = radius;
        cols = (field_w - 2 * padding) / (cell ? cell : 1);
        if (cols < 1)
            cols = 1;
        rows = (a->typed_len + cols - 1) / cols;
        if (rows < 1)
            rows = 1;
        field_h = rows * cell + 2 * padding;
        if (field_h < 2 * text_h)
            field_h = 2 * text_h;
        if (field_h <= (int)fb->h / 4 || radius <= 2)
            break;
        radius--;
    }

    if (a->current->error)
        err_h = text_h;

    total = title_h + gap + text_h + gap + field_h + gap + text_h;
    if (err_h)
        total += err_h + gap;

    y = ((int)fb->h - total) / 2;
    if (y < 0)
        y = 0;

    draw_text_centered(a, y, title_scale, COL_TITLE, "carlOS");
    y += title_h + gap;

    draw_text_centered(a, y, text_scale, COL_MESSAGE, msg);
    y += text_h + gap;

    if (err_h) {
        draw_text_centered(a, y, text_scale, COL_ERROR,
                           "That was not right. Try again.");
        y += err_h + gap;
    }

    field_x = ((int)fb->w - field_w) / 2;
    field_y = y;
    fill_rect(fb, field_x, field_y, field_w, field_h,
              pack_color(fb, COL_FIELD));
    fill_rect(fb, field_x, field_y + field_h - 2, field_w, 2,
              pack_color(fb, COL_ACCENT));

    for (i = 0; i < a->typed_len; i++) {
        int row = i / cols;
        int col = i % cols;
        int count = a->typed_len - row * cols;
        int row_w, cx, cy;
        if (count > cols)
            count = cols;
        row_w = count * cell;
        cx = field_x + (field_w - row_w) / 2 + cell / 2 + col * cell;
        cy = field_y + padding + row * cell + cell / 2;
        fill_circle(fb, cx, cy, radius, pack_color(fb, COL_DOT));
    }

    y = field_y + field_h + gap;
    draw_text_centered(a, y, text_scale, COL_HINT,
                       "Enter to unlock, Backspace to correct");

    write_snapshot(a);
}

/* ------------------------------------------------------------------ tty */

static void tty_mode(struct app *a, int graphics)
{
    if (a->tty_fd < 0)
        return;
    if (ioctl(a->tty_fd, KDSETMODE, graphics ? KD_GRAPHICS : KD_TEXT) < 0)
        fprintf(stderr, "carlos-pin-prompt: KDSETMODE: %s\n", strerror(errno));
    a->tty_graphics = graphics;
}

/* --------------------------------------------------------------- question */

static struct question *q_find(struct app *a, const char *path)
{
    size_t i;
    for (i = 0; i < a->nq; i++)
        if (strcmp(a->q[i]->path, path) == 0)
            return a->q[i];
    return NULL;
}

static void q_add(struct app *a, struct question *q)
{
    if (a->nq == a->capq) {
        a->capq = a->capq ? a->capq * 2 : 8;
        a->q = xrealloc(a->q, a->capq * sizeof(*a->q));
    }
    a->q[a->nq++] = q;
}

static int parse_question(struct app *a, const char *path,
                          const struct stat *st, struct question *q)
{
    int fd;
    char buf[8192];
    ssize_t n;
    char *line, *save = NULL;
    int in_ask = 0;

    memset(q, 0, sizeof(*q));
    copy_str(q->path, sizeof(q->path), path);
    q->mtime = st->st_mtim;
    q->seq = a->seq++;

    fd = open(path, O_RDONLY);
    if (fd < 0)
        return -1;
    n = read(fd, buf, sizeof(buf) - 1);
    close(fd);
    if (n < 0)
        return -1;
    buf[n] = '\0';

    for (line = strtok_r(buf, "\n", &save); line;
         line = strtok_r(NULL, "\n", &save)) {
        char *eq;
        size_t l = strlen(line);
        while (l > 0 && (line[l - 1] == '\r' || line[l - 1] == ' '))
            line[--l] = '\0';
        if (line[0] == '[') {
            in_ask = strcmp(line, "[Ask]") == 0;
            continue;
        }
        if (!in_ask)
            continue;
        eq = strchr(line, '=');
        if (!eq)
            continue;
        *eq = '\0';
        eq++;
        if (strcmp(line, "PID") == 0) {
            q->pid = (pid_t)strtol(eq, NULL, 10);
        } else if (strcmp(line, "Socket") == 0) {
            copy_str(q->socket, sizeof(q->socket), eq);
            q->has_socket = q->socket[0] != '\0';
        } else if (strcmp(line, "AcceptCached") == 0) {
            q->accept_cached = strcmp(eq, "1") == 0 ||
                               strcmp(eq, "yes") == 0;
        } else if (strcmp(line, "Echo") == 0) {
            q->echo = strcmp(eq, "1") == 0 || strcmp(eq, "yes") == 0;
        } else if (strcmp(line, "NotAfter") == 0) {
            q->not_after = strtoll(eq, NULL, 10);
        } else if (strcmp(line, "Message") == 0) {
            copy_str(q->message, sizeof(q->message), eq);
        } else if (strcmp(line, "Icon") == 0) {
            copy_str(q->icon, sizeof(q->icon), eq);
        } else if (strcmp(line, "Id") == 0) {
            copy_str(q->id, sizeof(q->id), eq);
        }
        /* Unknown keys are ignored. */
    }
    return q->has_socket ? 0 : -1;
}

static int q_compare(const void *pa, const void *pb)
{
    const struct question *a = *(const struct question *const *)pa;
    const struct question *b = *(const struct question *const *)pb;
    if (a->mtime.tv_sec != b->mtime.tv_sec)
        return a->mtime.tv_sec < b->mtime.tv_sec ? -1 : 1;
    if (a->mtime.tv_nsec != b->mtime.tv_nsec)
        return a->mtime.tv_nsec < b->mtime.tv_nsec ? -1 : 1;
    if (a->seq != b->seq)
        return a->seq < b->seq ? -1 : 1;
    return 0;
}

static void rescan_ask(struct app *a)
{
    DIR *d;
    struct dirent *de;
    size_t i;

    for (i = 0; i < a->nq; i++)
        a->q[i]->present = 0;

    d = opendir(a->ask_dir);
    if (!d) {
        fprintf(stderr, "carlos-pin-prompt: %s: %s\n", a->ask_dir,
                strerror(errno));
        return;
    }
    while ((de = readdir(d)) != NULL) {
        char path[PATH_MAX];
        struct stat st;
        struct question *q;
        if (strncmp(de->d_name, "ask.", 4) != 0)
            continue;
        if (snprintf(path, sizeof(path), "%s/%s", a->ask_dir,
                     de->d_name) >= (int)sizeof(path))
            continue;
        if (stat(path, &st) < 0 || !S_ISREG(st.st_mode))
            continue;
        q = q_find(a, path);
        if (q) {
            q->present = 1;
            continue;
        }
        q = xmalloc(sizeof(*q));
        if (parse_question(a, path, &st, q) < 0) {
            LOG("question %s: no Socket=, skipped", de->d_name);
            free(q);
            continue;
        }
        LOG("question %s: pid %d, not after %lld (now %lld), message \"%s\"", de->d_name,
            (int)q->pid, (long long)q->not_after, mono_us(), q->message);
        q->present = 1;
        if (a->have_last_answer &&
            mono_us() - a->last_answer_us <= 2000000LL &&
            strcmp(q->id, a->last_id) == 0 &&
            strcmp(q->message, a->last_msg) == 0)
            q->error = 1;
        q_add(a, q);
    }
    closedir(d);

    if (a->nq > 1)
        qsort(a->q, a->nq, sizeof(*a->q), q_compare);
}

static int q_valid(const struct question *q)
{
    if (!q->present || q->answered || !q->has_socket)
        return 0;
    if (q->not_after > 0 && mono_us() >= q->not_after)
        return 0;
    if (q->pid > 0) {
        if (kill(q->pid, 0) < 0 && errno == ESRCH)
            return 0;
    }
    return 1;
}

static struct question *q_pick(struct app *a)
{
    size_t i;
    for (i = 0; i < a->nq; i++)
        if (q_valid(a->q[i]))
            return a->q[i];
    return NULL;
}

static void purge_questions(struct app *a)
{
    size_t i, out = 0;
    for (i = 0; i < a->nq; i++) {
        struct question *q = a->q[i];
        if (!q->present && q != a->current) {
            free(q);
        } else {
            a->q[out++] = q;
        }
    }
    a->nq = out;
}

/* --------------------------------------------------------------- keyboard */

static void grab_all(struct app *a, int on)
{
    size_t i;
    if (a->keys_stdin)
        return;
    for (i = 0; i < a->nifds; i++) {
        if (ioctl(a->ifds[i], EVIOCGRAB, on ? 1 : 0) < 0) {
            /* A device that cannot be grabbed is still readable. */
        }
    }
    a->grabbed = on;
}

static int device_has_enter(int fd)
{
    unsigned long bits[(KEY_MAX / (8 * sizeof(unsigned long))) + 2];
    size_t len = sizeof(bits);

    memset(bits, 0, sizeof(bits));
    if (ioctl(fd, EVIOCGBIT(0, len), bits) < 0)
        return 0;
    if (!(bits[EV_KEY / (8 * sizeof(unsigned long))] &
          (1UL << (EV_KEY % (8 * sizeof(unsigned long))))))
        return 0;

    memset(bits, 0, sizeof(bits));
    if (ioctl(fd, EVIOCGBIT(EV_KEY, len), bits) < 0)
        return 0;
    if (!(bits[KEY_ENTER / (8 * sizeof(unsigned long))] &
          (1UL << (KEY_ENTER % (8 * sizeof(unsigned long))))))
        return 0;
    return 1;
}

static void input_scan(struct app *a)
{
    DIR *d;
    struct dirent *de;
    size_t i;

    for (i = 0; i < a->nifds; i++)
        close(a->ifds[i]);
    a->nifds = 0;
    a->grabbed = 0;
    if (a->keys_stdin)
        return;

    d = opendir(a->input_dir);
    if (!d)
        return;
    while ((de = readdir(d)) != NULL) {
        char path[PATH_MAX];
        int fd;
        if (strncmp(de->d_name, "event", 5) != 0)
            continue;
        if (snprintf(path, sizeof(path), "%s/%s", a->input_dir,
                     de->d_name) >= (int)sizeof(path))
            continue;
        fd = open(path, O_RDONLY | O_NONBLOCK);
        if (fd < 0)
            continue;
        if (!device_has_enter(fd)) {
            close(fd);
            continue;
        }
        if (a->nifds == a->capifds) {
            a->capifds = a->capifds ? a->capifds * 2 : 8;
            a->ifds = xrealloc(a->ifds, a->capifds * sizeof(*a->ifds));
        }
        a->ifds[a->nifds++] = fd;
    }
    closedir(d);
    if (a->shown)
        grab_all(a, 1);
}

static int key_char(int code)
{
    if (code >= KEY_A && code <= KEY_Z)
        return 'a' + (code - KEY_A);
    if (code == KEY_MINUS || code == KEY_KPMINUS)
        return '-';
    switch (code) {
    case KEY_0: return '0';
    case KEY_1: return '1';
    case KEY_2: return '2';
    case KEY_3: return '3';
    case KEY_4: return '4';
    case KEY_5: return '5';
    case KEY_6: return '6';
    case KEY_7: return '7';
    case KEY_8: return '8';
    case KEY_9: return '9';
    case KEY_KP0: return '0';
    case KEY_KP1: return '1';
    case KEY_KP2: return '2';
    case KEY_KP3: return '3';
    case KEY_KP4: return '4';
    case KEY_KP5: return '5';
    case KEY_KP6: return '6';
    case KEY_KP7: return '7';
    case KEY_KP8: return '8';
    case KEY_KP9: return '9';
    default: return -1;
    }
}

static void send_answer(struct app *a)
{
    char payload[MAX_SECRET + 1];
    struct sockaddr_un sa;
    ssize_t n;

    if (!a->current || a->typed_len == 0)
        return;
    if (a->sock < 0) {
        a->sock = socket(AF_UNIX, SOCK_DGRAM, 0);
        if (a->sock < 0) {
            fprintf(stderr, "carlos-pin-prompt: socket: %s\n",
                    strerror(errno));
            return;
        }
    }
    memset(&sa, 0, sizeof(sa));
    sa.sun_family = AF_UNIX;
    copy_str(sa.sun_path, sizeof(sa.sun_path), a->current->socket);

    payload[0] = '+';
    memcpy(payload + 1, a->typed, (size_t)a->typed_len);
    n = sendto(a->sock, payload, (size_t)a->typed_len + 1, 0,
               (struct sockaddr *)&sa, sizeof(sa));
    explicit_bzero(payload, sizeof(payload));
    if (n != (ssize_t)a->typed_len + 1) {
        fprintf(stderr, "carlos-pin-prompt: sendto: %s\n", strerror(errno));
        return;
    }

    copy_str(a->last_id, sizeof(a->last_id), a->current->id);
    copy_str(a->last_msg, sizeof(a->last_msg), a->current->message);
    a->last_answer_us = mono_us();
    a->have_last_answer = 1;
    a->current->answered = 1;
    wipe_secret(a);

    if (a->once) {
        /* Keep the frame that is on screen (tests snapshot it). */
        a->shown = 0;
        tty_mode(a, 0);
        grab_all(a, 0);
        exit(0);
    }
}

static void handle_key(struct app *a, int action, int ch)
{
    if (!a->current || a->current->answered)
        return;
    switch (action) {
    case 1: /* character */
        if (ch >= 0 && a->typed_len < MAX_SECRET) {
            a->typed[a->typed_len++] = (char)ch;
            a->typed[a->typed_len] = '\0';
            render(a);
        }
        break;
    case 2: /* backspace */
        if (a->typed_len > 0) {
            a->typed_len--;
            a->typed[a->typed_len] = '\0';
            render(a);
        }
        break;
    case 3: /* enter */
        send_answer(a);
        break;
    case 4: /* escape */
        wipe_secret(a);
        render(a);
        break;
    default:
        break;
    }
}

/* Parse one byte from --keys-stdin. */
static void stdin_byte(struct app *a, unsigned char c)
{
    int action = 0, ch = -1;
    if (c >= '0' && c <= '9') {
        action = 1;
        ch = c;
    } else if (c >= 'a' && c <= 'z') {
        action = 1;
        ch = c;
    } else if (c >= 'A' && c <= 'Z') {
        action = 1;
        ch = c - 'A' + 'a';
    } else if (c == '-') {
        action = 1;
        ch = '-';
    } else if (c == '\n') {
        action = 3;
    } else if (c == '\b' || c == 0x7f) {
        action = 2;
    } else if (c == 0x1b) {
        action = 4;
    }
    if (action)
        handle_key(a, action, ch);
}

static void read_stdin(struct app *a)
{
    unsigned char buf[64];
    ssize_t n;
    size_t i;
    if (a->stdin_fd < 0)
        return;
    n = read(a->stdin_fd, buf, sizeof(buf));
    if (n < 0) {
        if (errno == EAGAIN || errno == EWOULDBLOCK || errno == EINTR)
            return;
        a->stdin_fd = -1;
        return;
    }
    if (n == 0) {
        a->stdin_fd = -1;
        return;
    }
    for (i = 0; i < (size_t)n; i++)
        stdin_byte(a, buf[i]);
}

static void read_keyboards(struct app *a)
{
    size_t i;
    for (i = 0; i < a->nifds; i++) {
        struct input_event ev;
        ssize_t n;
        for (;;) {
            n = read(a->ifds[i], &ev, sizeof(ev));
            if (n < 0) {
                if (errno == EINTR)
                    continue;
                break;
            }
            if (n == 0)
                break;
            if (n != (ssize_t)sizeof(ev))
                continue;
            if (ev.type != EV_KEY || (ev.value != 1 && ev.value != 2))
                continue;
            if (ev.code == KEY_BACKSPACE)
                handle_key(a, 2, 0);
            else if (ev.code == KEY_ENTER || ev.code == KEY_KPENTER)
                handle_key(a, 3, 0);
            else if (ev.code == KEY_ESC)
                handle_key(a, 4, 0);
            else
                handle_key(a, 1, key_char(ev.code));
        }
    }
}

/* --------------------------------------------------------------- display */

static void show_question(struct app *a, struct question *q)
{
    LOG("showing \"%s\" on %ux%u, %zu keyboard(s)", q->message, a->fb.w, a->fb.h, a->nifds);
    a->current = q;
    a->current->error = q->error;
    wipe_secret(a);
    a->shown = 1;
    tty_mode(a, 1);
    grab_all(a, 1);
    render(a);
}

static void hide_prompt(struct app *a)
{
    LOG("hiding the prompt");
    wipe_secret(a);
    if (a->tty_graphics)
        tty_mode(a, 0);
    grab_all(a, 0);
    a->shown = 0;
    a->current = NULL;
    fill_rect(&a->fb, 0, 0, (int)a->fb.w, (int)a->fb.h,
              pack_color(&a->fb, COL_BG));
    write_snapshot(a);
}

static void sync_display(struct app *a)
{
    if (a->current && !q_valid(a->current)) {
        hide_prompt(a);
    }
    if (!a->current) {
        struct question *q = q_pick(a);
        if (!q && a->nq > 0)
            LOG("%zu question(s), none valid", a->nq);
        if (q)
            show_question(a, q);
        else if (a->shown)
            hide_prompt(a);
    }
}

/* ------------------------------------------------------------------ main */

static void on_signal(int sig)
{
    (void)sig;
    g_stop = 1;
}

static void cleanup(struct app *a)
{
    size_t i;
    if (a->tty_graphics)
        tty_mode(a, 0);
    if (a->grabbed)
        grab_all(a, 0);
    wipe_secret(a);
    for (i = 0; i < a->nifds; i++)
        close(a->ifds[i]);
    if (a->ask_ifd >= 0)
        close(a->ask_ifd);
    if (a->input_ifd >= 0)
        close(a->input_ifd);
    if (a->sock >= 0)
        close(a->sock);
    if (a->tty_fd >= 0)
        close(a->tty_fd);
    font_free(&a->font);
    fb_close(&a->fb);
}

static void usage(FILE *out)
{
    fprintf(out,
        "usage: carlos-pin-prompt [options]\n"
        "  --ask-dir DIR        ask-password directory (default /run/systemd/ask-password)\n"
        "  --fb PATH            framebuffer or regular test file (default /dev/fb0)\n"
        "  --fb-geometry WxH    geometry for a regular --fb file\n"
        "  --tty PATH|none      virtual terminal for KD_GRAPHICS (default /dev/tty1)\n"
        "  --input DIR          evdev directory (default /dev/input)\n"
        "  --font PATH          uncompressed PSF2 font\n"
        "  --snapshot FILE      write each frame as binary PPM (test hook)\n"
        "  --keys-stdin         read keys from standard input (test hook)\n"
        "  --once               exit after answering one question\n"
        "  --verbose            each decision on standard error\n"
        "  --help               this message\n");
}

int main(int argc, char **argv)
{
    struct app a;
    struct sigaction sa;
    int i;

    memset(&a, 0, sizeof(a));
    a.ask_dir = "/run/systemd/ask-password";
    a.fb_path = "/dev/fb0";
    a.tty_path = "/dev/tty1";
    a.input_dir = "/dev/input";
    a.font_path = NULL;
    a.snapshot = NULL;
    a.tty_fd = -1;
    a.ask_ifd = -1;
    a.input_ifd = -1;
    a.stdin_fd = -1;
    a.sock = -1;
    a.fb.fd = -1;

    for (i = 1; i < argc; i++) {
        if (strcmp(argv[i], "--ask-dir") == 0 && i + 1 < argc) {
            a.ask_dir = argv[++i];
        } else if (strcmp(argv[i], "--fb") == 0 && i + 1 < argc) {
            a.fb_path = argv[++i];
        } else if (strcmp(argv[i], "--fb-geometry") == 0 && i + 1 < argc) {
            a.geometry = argv[++i];
        } else if (strcmp(argv[i], "--tty") == 0 && i + 1 < argc) {
            a.tty_path = argv[++i];
        } else if (strcmp(argv[i], "--input") == 0 && i + 1 < argc) {
            a.input_dir = argv[++i];
        } else if (strcmp(argv[i], "--font") == 0 && i + 1 < argc) {
            a.font_path = argv[++i];
        } else if (strcmp(argv[i], "--snapshot") == 0 && i + 1 < argc) {
            a.snapshot = argv[++i];
        } else if (strcmp(argv[i], "--keys-stdin") == 0) {
            a.keys_stdin = 1;
        } else if (strcmp(argv[i], "--verbose") == 0) {
            g_verbose = 1;
        } else if (strcmp(argv[i], "--once") == 0) {
            a.once = 1;
        } else if (strcmp(argv[i], "--help") == 0) {
            usage(stdout);
            return 0;
        } else {
            fprintf(stderr, "carlos-pin-prompt: unknown option %s\n", argv[i]);
            usage(stderr);
            return 1;
        }
    }

    memset(&sa, 0, sizeof(sa));
    sa.sa_handler = on_signal;
    sigemptyset(&sa.sa_mask);
    sigaction(SIGTERM, &sa, NULL);
    sigaction(SIGINT, &sa, NULL);

    fb_open(&a);
    LOG("framebuffer %s: %ux%u", a.fb_path, a.fb.w, a.fb.h);
    font_load(&a, a.font_path);

    if (a.tty_path && strcmp(a.tty_path, "none") != 0) {
        a.tty_fd = open(a.tty_path, O_RDWR | O_NOCTTY);
        if (a.tty_fd < 0)
            fprintf(stderr, "carlos-pin-prompt: %s: %s (continuing without it)\n",
                    a.tty_path, strerror(errno));
    }

    a.ask_ifd = inotify_init1(IN_NONBLOCK | IN_CLOEXEC);
    if (a.ask_ifd < 0)
        die("inotify_init1");
    if (inotify_add_watch(a.ask_ifd, a.ask_dir,
                          IN_CLOSE_WRITE | IN_MOVED_TO | IN_DELETE |
                          IN_MOVED_FROM) < 0)
        die(a.ask_dir);

    if (!a.keys_stdin) {
        a.input_ifd = inotify_init1(IN_NONBLOCK | IN_CLOEXEC);
        if (a.input_ifd < 0)
            die("inotify_init1");
        if (inotify_add_watch(a.input_ifd, a.input_dir,
                              IN_CREATE | IN_MOVED_TO | IN_DELETE |
                              IN_ATTRIB) < 0) {
            /* No input directory (tests use --input /nonexistent). */
            close(a.input_ifd);
            a.input_ifd = -1;
        }
        input_scan(&a);
    } else {
        int fl = fcntl(STDIN_FILENO, F_GETFL);
        if (fl < 0 || fcntl(STDIN_FILENO, F_SETFL, fl | O_NONBLOCK) < 0)
            die("fcntl stdin");
        a.stdin_fd = STDIN_FILENO;
    }

    a.snapshot_on = a.snapshot != NULL;

    rescan_ask(&a);
    sync_display(&a);

    while (!g_stop) {
        struct pollfd *pfds;
        int np = 0, ask_i = -1, input_i = -1, stdin_i = -1;
        int need;
        size_t off_ev, k;
        int r;

        need = (a.ask_ifd >= 0 ? 1 : 0) + (a.input_ifd >= 0 ? 1 : 0) +
               (a.stdin_fd >= 0 ? 1 : 0) + (int)a.nifds;
        pfds = xmalloc((size_t)(need ? need : 1) * sizeof(*pfds));

        if (a.ask_ifd >= 0) {
            ask_i = np;
            pfds[np].fd = a.ask_ifd;
            pfds[np].events = POLLIN;
            pfds[np].revents = 0;
            np++;
        }
        if (a.input_ifd >= 0) {
            input_i = np;
            pfds[np].fd = a.input_ifd;
            pfds[np].events = POLLIN;
            pfds[np].revents = 0;
            np++;
        }
        if (a.stdin_fd >= 0) {
            stdin_i = np;
            pfds[np].fd = a.stdin_fd;
            pfds[np].events = POLLIN;
            pfds[np].revents = 0;
            np++;
        }
        off_ev = (size_t)np;
        for (k = 0; k < a.nifds; k++) {
            pfds[np].fd = a.ifds[k];
            pfds[np].events = POLLIN;
            pfds[np].revents = 0;
            np++;
        }

        r = poll(pfds, (nfds_t)np, a.shown ? 250 : 1000);
        if (r < 0 && errno != EINTR) {
            free(pfds);
            die("poll");
        }
        /* systemd's console agent asks on the screen's VT too, and resets it to text first:
         * while a question shows, take graphics back and draw again whenever that happens. */
        if (a.shown && a.tty_fd >= 0) {
            int mode = KD_GRAPHICS;
            if (ioctl(a.tty_fd, KDGETMODE, &mode) == 0 && mode != KD_GRAPHICS) {
                LOG("the VT went back to text; drawing again");
                tty_mode(&a, 1);
                render(&a);
            }
        }
        if (g_stop) {
            free(pfds);
            break;
        }

        if (ask_i >= 0 && (pfds[ask_i].revents & POLLIN)) {
            char buf[4096];
            while (read(a.ask_ifd, buf, sizeof(buf)) > 0)
                ;
            rescan_ask(&a);
        }

        if (r > 0) {
            if (input_i >= 0 && (pfds[input_i].revents & POLLIN)) {
                char buf[4096];
                while (read(a.input_ifd, buf, sizeof(buf)) > 0)
                    ;
                input_scan(&a);
            }
            if (stdin_i >= 0 && (pfds[stdin_i].revents &
                                 (POLLIN | POLLHUP | POLLERR)))
                read_stdin(&a);
            for (k = 0; k < a.nifds; k++) {
                if (pfds[off_ev + k].revents & POLLIN) {
                    /* read_keyboards reads every device; cheap and keeps
                     * the event order simple. */
                    read_keyboards(&a);
                    break;
                }
            }
        }
        free(pfds);

        sync_display(&a);
        purge_questions(&a);
    }

    if (a.shown)
        hide_prompt(&a);
    cleanup(&a);
    return 0;
}
