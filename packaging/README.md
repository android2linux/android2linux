# Packaging

carlOS ships to Alpine Linux and to postmarketOS (phones, Alpine with phone support) as apk
packages from its own signed repository, by Alpine release (`alpine/v3.24/carlos`; postmarketOS v26.06 is
Alpine 3.24, and `v26.06/carlos` holds the same files for phones set up before),
[packages.trycarlos.dev](https://packages.trycarlos.dev) (the GitHub Pages repository
`trycarlos/packages`).

| Package | What it installs |
|---|---|
| `carlos` | For aarch64 (phones, Apple Silicon) and x86_64 (PCs and their virtual machines): the build under `/usr/lib/carlos` (the backend, `chromium-launch`, the page and Light's client), `/usr/bin/carlos-session` and the login screen's entry `/usr/share/wayland-sessions/carlos.desktop`. State stays in each user's `~/.local/share/carlos`. |
| `carlos-autologin` | Starts the device in carlOS, with no login screen: greetd logs the user in at boot, and carlOS's lock screen keeps the device. When the session ends, carlOS's greeter (`/usr/lib/carlos/greeter`) clears greetd's record of that boot's login and exits, greetd stops and is started again, and the user is back in carlOS. `/usr/lib/carlos/autologin` writes `/etc/greetd/carlos.toml` before greetd starts: `carlos-autologin-systemd` by a greetd drop-in, `carlos-autologin-openrc` by an OpenRC service and greetd's `cfgfile`, with greetd under `supervise-daemon` so it starts again (systemd's greetd unit restarts by itself), each installed by itself with its init system. |
| `carlos-openrc` | Installed by itself on OpenRC (Alpine): elogind, and D-Bus's and greetd's services, enabled, and udev made the device manager in place of mdev (as `setup-devd udev` does; elogind needs udev's seat tags), from the next boot, and polkit, through which elogind, NetworkManager and logind grant the session what it asks. With systemd (postmarketOS's default) it is not needed. |
| `carlos-phone-screen` | A phone's screen in a virtual machine: QEMU's display at 540x1200, so carlOS shows its phone layout (`scripts/vm-image ARCH --phone` builds a VM with it). |
| `carlos-bootsplash` | The boot splash: a Plymouth theme with the mustache, cream on cobalt. Installing it sets it as Plymouth's theme and makes the initramfs again; removing it goes back to postmarketOS's. |
| `postmarketos-ui-carlos` | What pmbootstrap installs to build carlOS's images (phones and virtual machines); pmbootstrap wants this name for it. It brings carlOS with its autologin, and trusts carlOS's repository: its public key in `/etc/apk/keys` and its line in `/etc/apk/repositories`, so `apk upgrade` keeps carlOS current. |
| `carlos-xiaomi-excalibur` | carlOS on the Xiaomi Redmi Note 9 Pro Max, in its image: the phone's device tree with the USB-C port dual-role, so USB-C chargers charge it. It is made on the phone from the kernel's own tree for its panel, at install, at each boot and when the kernel's trees change, and named in the boot entry through `/etc/deviceinfo`; a new image makes it at its first boot and uses it from the second. |
| `tqftpserv` | tqftpserv 1.3 (aarch64), as Alpine edge packages it, in place of the 1.1.1 that Alpine 3.24 and postmarketOS v26.06 ship: with 1.1.1 a Qualcomm phone's modem never goes online. It is the one package here that compiles; drop it once Alpine's release has 1.3. |

The packages repack what `phone/build.sh` builds (all static): nothing is compiled by abuild.

## A release

1. Set the version in `apk/*/APKBUILD` (`pkgver`, and `pkgrel=0`; a packaging-only change raises `pkgrel`).
2. `CARLOS_MAC=user@host phone/build.sh`, then `phone/build.sh x86_64`: the builds for both architectures, on the Mac, as `/tmp/phone-exp.tgz` and `/tmp/phone-exp-x86_64.tgz` there. Their files belong to root.
3. On the Mac: `scripts/build-packages ~/carlos-packages/alpine/v3.24` (after `phone/build.sh` and `phone/build.sh x86_64`). It builds the packages in the builder VM, in a rootless Alpine 3.24 userland (`abuild-in-alpine.sh`, bubblewrap), and signs them and the index with the package key from `~/.carlos-keys/apk`, which goes into the builder for the run and leaves with it.
4. From the laptop: `CARLOS_MAC=user@host scripts/publish-packages`: the repository goes to `trycarlos/packages` as one commit.
5. Attach the tarball to a GitHub Release `vVERSION` on trycarlos/carlos: the `carlos` APKBUILD's source names it there.

The package key is made once by `scripts/make-package-key` on the Mac; its public half is `keys/carlos-packages.rsa.pub`, which a phone puts in `/etc/apk/keys`.
