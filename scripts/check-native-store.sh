#!/bin/sh
# Run on the actual synced assets before Gradle Release / Xcode Archive.
# A stale cap sync can package different assets from the latest Vite build.
set -eu
public=${1:?expected the Capacitor public directory}
mode=$(cat "$public/native-store-mode.txt")
case "$mode" in
  off|sandbox|live) ;;
  *) echo 'Refusing to package a private demo or Test Store build. Rebuild and sync.' >&2; exit 1 ;;
esac
# Never log a matched line (minified code can include the entire app).
# Check all generated JS, including lazy chunks, even with an incorrect stamp.
set -- "$public"/assets/*.js
test -f "$1"
if LC_ALL=C grep -Eq '["'\'']test_[A-Za-z0-9]+["'\'']' "$@"; then
  echo 'RevenueCat Test Store key in release assets. Rebuild and sync.' >&2
  exit 1
else
  test "$?" = 1
fi
