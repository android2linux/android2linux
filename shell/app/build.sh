#!/bin/sh
# Builds the shell's page (this light app) and copies the build to DEST: what shell/build-image.sh
# and phone/build.sh put at share/carlos-shell/web. Installs the dependencies first when the lock
# file has changed (they link to light's checkout beside the repository, ../../../light), unless
# CARLOS_PAGE_INSTALL=0 (phone/build.sh borrows the Mac checkout's node_modules, read-only).
#
#   shell/app/build.sh DEST
set -eu
dest=$1
case $dest in /*) ;; *) dest=$PWD/$dest ;; esac
cd "$(dirname "$0")"
[ "${CARLOS_PAGE_INSTALL:-1}" = 0 ] || pnpm install --frozen-lockfile --prefer-offline --silent
npx light build >/dev/null
latest=$(ls -d .deployed/builds/* | tail -1)
rm -rf "$dest"
mkdir -p "$(dirname "$dest")"
cp -R "$latest" "$dest"
if [ -d icons ]; then
  rm -rf "$dest/icons"
  cp -R icons "$dest/icons"
fi
echo "page: $latest -> $dest"
