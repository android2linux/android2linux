#!/bin/sh
# Stages what the image carries in dist/image (pkgs/carlos-shell copies it): the backend for aarch64
# Linux (static, musl; scriptc cross-compiles with zig), the page, and the light files the page
# loads. scripts/builder runs this before every build.
set -eu
cd "$(dirname "$0")"
rm -rf dist/image
SCRIPTC_TARGET=aarch64-linux-musl npx scriptc build backend.ts -o dist/image/bin/carlos-shell --npm-static @lightstart/light
rm -f dist/image/bin/*.ll
# The development environment's terminal agent (pkgs/devvm-agent), static so it runs inside Alpine.
zig cc -target aarch64-linux-musl -static -s -O2 -Wall -Wextra -o dist/image/bin/carlos-devvm-agent ../pkgs/devvm-agent/agent.c
mkdir -p dist/image/share/carlos-shell/light/native/desktop
# The page: the light app in app/, built (one bundle, no inline script, so the installed web app's
# CSP and Trusted Types accept it). It finds the backend's bridge on its own.
app/build.sh dist/image/share/carlos-shell/web
cp light/packages/light/native/desktop/client.js dist/image/share/carlos-shell/light/native/desktop/
