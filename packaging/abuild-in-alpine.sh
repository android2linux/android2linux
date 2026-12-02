#!/bin/sh
# Runs in the builder VM (scripts/build-packages pipes it there): builds the packages in
# /tmp/carlos-apk/carlos/ with abuild, in an Alpine userland of the phone's release, made with
# bubblewrap in a user namespace (no root needed), and signs them and the index with the key in
# /tmp/carlos-apk/, for aarch64 and x86_64 (a repack: nothing is compiled, so one build machine
# serves both). The repository lands in /tmp/carlos-apk/repo/carlos/<arch>/.
set -eu
alpine=${ALPINE:-3.24}
root=$HOME/alpine-$alpine
work=/tmp/carlos-apk
bw() {
  nix --extra-experimental-features 'nix-command flakes' shell nixpkgs#bubblewrap -c \
    bwrap --unshare-user --uid 0 --gid 0 --bind "$root" / --dev /dev --proc /proc --tmpfs /tmp \
      --ro-bind /etc/resolv.conf /etc/resolv.conf --bind "$work" /work --setenv HOME /root \
      --setenv PATH /usr/sbin:/usr/bin:/sbin:/bin "$@"
}
if [ ! -x "$root/sbin/apk" ]; then
  base=https://dl-cdn.alpinelinux.org/alpine/v$alpine/releases/aarch64
  file=$(curl -fsSL "$base/latest-releases.yaml" | sed -n 's/^ *file: \(alpine-minirootfs-[^ ]*-aarch64.tar.gz\)$/\1/p' | head -1)
  [ -n "$file" ] || { echo "no minirootfs for Alpine $alpine" >&2; exit 1; }
  rm -rf "$root" && mkdir -p "$root"
  curl -fsSL "$base/$file" | tar -xz -C "$root"
fi
[ -x "$root/usr/bin/abuild" ] || bw /bin/sh -c 'apk add -q abuild'
bw /bin/sh -euc '
  key=$(ls /work/*.rsa)
  cp "$key.pub" /etc/apk/keys/
  export PACKAGER="carlOS <packages@trycarlos.dev>" PACKAGER_PRIVKEY="$key" REPODEST=/work/repo SRCDEST=/work/src
  cp "$key.pub" /work/carlos/postmarketos-ui-carlos/
  for arch in aarch64 x86_64; do
    [ -f /work/src/carlos-*-$arch.tar.gz ] || { echo "no tarball for $arch" >&2; exit 1; }
    for pkg in carlos postmarketos-ui-carlos; do
      cd /work/carlos/$pkg
      CARCH=$arch abuild -F checksum
      CARCH=$arch abuild -F -d
    done
    ls -l /work/repo/carlos/$arch
  done
'
