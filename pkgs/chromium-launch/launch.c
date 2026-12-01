/* chromium-launch CHROMIUM [ARGS...]: runs Chromium without capabilities, with this process's
 * stdin and stdout as its DevTools pipe (--remote-debugging-pipe reads commands on fd 3 and
 * writes on fd 4), so the program that started the launcher, and nothing else, drives it. */
#include <fcntl.h>
#include <linux/capability.h>
#include <stdio.h>
#include <sys/prctl.h>
#include <sys/syscall.h>
#include <unistd.h>

/* pam_systemd gives a seat's session CAP_WAKE_ALARM in its ambient set; a browser needs no
 * capability, and sandboxes refuse to start holding one they were not setuid for. */
static void drop_capabilities(void) {
  struct __user_cap_header_struct header = { _LINUX_CAPABILITY_VERSION_3, 0 };
  struct __user_cap_data_struct data[2] = { { 0 } };
  if (prctl(PR_CAP_AMBIENT, PR_CAP_AMBIENT_CLEAR_ALL, 0, 0, 0) != 0 ||
      syscall(SYS_capset, &header, data) != 0) {
    perror("chromium-launch: dropping capabilities");
    _exit(1);
  }
}

int main(int argc, char **argv) {
  if (argc < 2) {
    fprintf(stderr, "usage: chromium-launch CHROMIUM [ARGS...]\n");
    return 2;
  }
  drop_capabilities();
  /* The pipe moves to 3 and 4 first (/dev/null, opened before, could have taken 3); then
   * Chromium's own stdin is empty and its stdout joins stderr. */
  if (dup2(0, 3) < 0 || dup2(1, 4) < 0) {
    perror("chromium-launch: setting up the pipe");
    return 1;
  }
  int null = open("/dev/null", O_RDONLY);
  if (null < 0 || dup2(null, 0) < 0 || dup2(2, 1) < 0) {
    perror("chromium-launch: setting up stdio");
    return 1;
  }
  if (null > 4) close(null);
  execv(argv[1], argv + 1);
  perror("chromium-launch: exec");
  return 1;
}
