#!/bin/sh
set -eu

cd "$(dirname "$0")/.."

chromium=""
rest=""

for f in test/*.test.ts; do
  if grep -q -F "desktop-isolation.ts" "$f"; then
    chromium="$chromium $f"
  else
    rest="$rest $f"
  fi
done

status=0

if [ -n "$rest" ]; then
  node --test $rest || status=1
fi

if [ -n "$chromium" ]; then
  node --test --test-concurrency=1 $chromium || status=1
fi

exit "$status"
