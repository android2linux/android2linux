/*
 * reboot-bootloader: restarts the phone into its bootloader (fastboot), as `systemctl reboot
 * --reboot-argument=bootloader` did under systemd; OpenRC's and BusyBox's reboot take no argument.
 * Built static by zig on the Mac (cc -target aarch64-linux-musl -static), run as root. It syncs the
 * disks and restarts at once, without stopping the services: for a phone about to be flashed.
 */
#include <linux/reboot.h>
#include <sys/syscall.h>
#include <unistd.h>

int main(void) {
	sync();
	return (int)syscall(SYS_reboot, LINUX_REBOOT_MAGIC1, LINUX_REBOOT_MAGIC2, LINUX_REBOOT_CMD_RESTART2, "bootloader");
}
