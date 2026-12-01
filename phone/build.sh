#!/bin/sh
# Builds the phone's binaries on the Mac and fetches them: the backend (static aarch64 musl, as
# shell/build-image.sh makes it) with the page (shell/app, built) and light's client, and
# chromium-launch (static aarch64 musl). No builder VM: one cross-compile, a minute or two. Output: phone/dist/carlos-phone.tgz.
#
# It builds the laptop's HEAD in its own clone on the Mac (/tmp/phone-src, from the branch
# phone-build), so the Mac's checkout, which other sessions' jobs use, is never touched.
# CARLOS_MAC must be set to the Mac that builds, as user@host.
set -eu
mac=${CARLOS_MAC:?set CARLOS_MAC to the Mac that builds, user@host}
here=$(cd "$(dirname "$0")" && pwd)
mkdir -p "$here/dist"

git -C "$here/.." push -q -f mac HEAD:refs/heads/phone-build

cat > /tmp/phone-build.sh <<'JOB'
export PATH=$HOME/.local/bin:/run/current-system/sw/bin:/opt/homebrew/bin:$PATH
set -eu
rm -rf /tmp/phone-src
git clone -q --no-hardlinks --branch phone-build ~/Projects/carlos /tmp/phone-src
# The shell's dependencies and light come from the Mac's own checkouts, read-only.
ln -s ~/Projects/carlos/shell/node_modules /tmp/phone-src/shell/node_modules
ln -s ~/Projects/carlos/shell/app/node_modules /tmp/phone-src/shell/app/node_modules
rm -f /tmp/phone-src/shell/light && ln -s ~/Projects/light /tmp/phone-src/shell/light
cd /tmp/phone-src
out=/tmp/phone-exp
rm -rf "$out" /tmp/phone-exp.tgz
mkdir -p "$out/bin" "$out/share/carlos-shell/light/native/desktop"
git log --oneline -1 > "$out/commit"
cd shell
SCRIPTC_TARGET=aarch64-linux-musl npx scriptc build backend.ts -o "$out/bin/carlos-shell" --npm-static @lightstart/light
rm -f "$out"/bin/*.ll
CARLOS_PAGE_INSTALL=0 app/build.sh "$out/share/carlos-shell/web"
cp light/packages/light/native/desktop/client.js "$out/share/carlos-shell/light/native/desktop/"
cd ..
zig cc -target aarch64-linux-musl -static -O2 pkgs/chromium-launch/launch.c -o "$out/bin/chromium-launch"
file "$out/bin/carlos-shell" "$out/bin/chromium-launch"
cd /tmp && COPYFILE_DISABLE=1 tar --no-xattrs --uid 0 --gid 0 --uname root --gname root -czf phone-exp.tgz phone-exp
echo DONE
JOB

scp -q /tmp/phone-build.sh "$mac:/tmp/"
ssh -o BatchMode=yes "$mac" 'nohup caffeinate -i sh /tmp/phone-build.sh > /tmp/phone-build.log 2>&1 < /dev/null &'
while ssh -o BatchMode=yes "$mac" 'pgrep -f "sh /tmp/phone-build.sh" >/dev/null'; do sleep 10; done
ssh -o BatchMode=yes "$mac" 'tail -4 /tmp/phone-build.log'
ssh -o BatchMode=yes "$mac" 'tail -1 /tmp/phone-build.log' | grep -q DONE || { echo "build failed: ssh $mac cat /tmp/phone-build.log" >&2; exit 1; }
scp -q "$mac:/tmp/phone-exp.tgz" "$here/dist/carlos-phone.tgz"
echo "phone/dist/carlos-phone.tgz ($(tar xzOf "$here/dist/carlos-phone.tgz" phone-exp/commit))"
