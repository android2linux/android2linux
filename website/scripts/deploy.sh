#!/bin/sh
# Publishes carlOS on GitHub Pages: this site, prerendered, to trycarlos/trycarlos.dev (trycarlos.dev), and
# the OS itself, the carlOS app's SPA build, to trycarlos/os (os.trycarlos.dev), which the site's
# live phone frames. Each repository holds only the latest build, as its one commit (a deploy
# replaces the history, so nothing an old build carried stays public); the source stays here, in the
# private carlOS repository.
#
#   scripts/deploy.sh            both
#   scripts/deploy.sh site|os    one of them
set -eu
here=$(cd "$(dirname "$0")/.." && pwd)
app=$here/../shell/app
what=${1:-all}
out=$(mktemp -d)
trap 'rm -rf "$out"' EXIT

publish() {
  repo=$1 domain=$2 from=$3 note=$4
  work=$out/$(basename "$repo")
  mkdir -p "$work"
  cp -R "$from"/. "$work"/
  printf '%s\n' "$domain" > "$work/CNAME"
  touch "$work/.nojekyll"
  git -C "$work" init -q -b main
  git -C "$work" add -A
  git -C "$work" commit -q -m "Deploy $note"
  git -C "$work" push -q -f "git@github.com:$repo.git" main
  echo "$repo: deployed $note -> https://$domain/"
}

if [ "$what" = all ] || [ "$what" = site ]; then
  (cd "$here" && npx light build >/dev/null)
  site=$(git -C "$here" log -1 --format=%h -- . 2>/dev/null || echo local)
  publish trycarlos/trycarlos.dev trycarlos.dev "$here/.deployed/current/" "site $site"
fi
if [ "$what" = all ] || [ "$what" = os ]; then
  "$app/build.sh" "$out/os-build" >/dev/null
  os=$(git -C "$app" log -1 --format=%h -- . 2>/dev/null || echo local)
  publish trycarlos/os os.trycarlos.dev "$out/os-build" "os $os"
fi
