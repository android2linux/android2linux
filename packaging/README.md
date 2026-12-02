# Packaging

carlOS ships to phones running postmarketOS as apk packages from its own signed repository,
[packages.trycarlos.dev](https://packages.trycarlos.dev) (the GitHub Pages repository
`trycarlos/packages`).

| Package | What it installs |
|---|---|
| `carlos` | For aarch64 (phones, Apple Silicon) and x86_64 (PCs and their virtual machines): the build under `/usr/lib/carlos` (the backend, `chromium-launch`, the page and Light's client), `/usr/bin/carlos-session` and the login screen's entry `/usr/share/wayland-sessions/carlos.desktop`. State stays in each user's `~/.local/share/carlos`. |
| `carlos-autologin` | Starts the phone in carlOS: a greetd drop-in that, before greetd starts, writes `/etc/greetd/carlos.toml` (Phrog's config, and the phone's user logged in once at boot into carlOS, by `/usr/lib/carlos/autologin`). Phrog comes back when the session ends; removing the package removes it. |
| `carlos-phone-screen` | A phone's screen in a virtual machine: QEMU's display at 540x1200, so carlOS shows its phone layout (`scripts/vm-image ARCH --phone` builds a VM with it). |
| `carlos-bootsplash` | The boot splash: a Plymouth theme with the mustache, cream on cobalt. Installing it sets it as Plymouth's theme and makes the initramfs again; removing it goes back to postmarketOS's. |
| `postmarketos-ui-carlos` | carlOS as a postmarketOS interface, for `pmbootstrap init` and carlOS's images (phones and virtual machines). It points greetd at Phrog (as Phosh's UI package does) and trusts carlOS's repository: its public key in `/etc/apk/keys` and its line in `/etc/apk/repositories`, so `apk upgrade` keeps carlOS current. |

The packages repack what `phone/build.sh` builds (all static): nothing is compiled by abuild.

## A release

1. Set the version in `apk/*/APKBUILD` (`pkgver`, and `pkgrel=0`; a packaging-only change raises `pkgrel`).
2. `CARLOS_MAC=user@host phone/build.sh`, then `phone/build.sh x86_64`: the builds for both architectures, on the Mac, as `/tmp/phone-exp.tgz` and `/tmp/phone-exp-x86_64.tgz` there. Their files belong to root.
3. On the Mac: `scripts/build-packages ~/carlos-packages/v26.06` (after `phone/build.sh` and `phone/build.sh x86_64`). It builds the packages in the builder VM, in a rootless Alpine 3.24 userland (`abuild-in-alpine.sh`, bubblewrap), and signs them and the index with the package key from `~/.carlos-keys/apk`, which goes into the builder for the run and leaves with it.
4. From the laptop: `CARLOS_MAC=user@host scripts/publish-packages`: the repository goes to `trycarlos/packages` as one commit.
5. Attach the tarball to a GitHub Release `vVERSION` on trycarlos/carlos: the `carlos` APKBUILD's source names it there.

The package key is made once by `scripts/make-package-key` on the Mac; its public half is `keys/carlos-packages.rsa.pub`, which a phone puts in `/etc/apk/keys`.
