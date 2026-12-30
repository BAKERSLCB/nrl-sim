#!/bin/sh
# #1677: never sign a stale, unlabelled or debug sync with the Play upload key.
set -eu
public=${1:?expected synced Android assets}
profile=$(cat "$public/android-profile.txt")
store=off
if test -f "$public/native-store-mode.txt"; then
  store=$(cat "$public/native-store-mode.txt")
fi
case "$profile:$store:${NRL_CLOSED_TEST:-}:${NRL_RC_MODE:-}" in
  closed:off:1:) ;;
  paid:live:0:live)
    test "${VITE_RELEASE:-}" = 1
    test "${VITE_COMMERCIAL:-}" = 1
    sh "$(dirname "$0")/check-native-store.sh" "$public"
    exit 0 ;;
  private:sandbox::sandbox|private:sandbox:0:sandbox)
    # #1961 controls the isolated, explicitly requested store test track.
    # An ordinary Play dispatch must never sign it.
    test -z "${VITE_APP_ENV:-}"
    test -z "${VITE_RELEASE:-}"
    sh "$(dirname "$0")/check-native-store.sh" "$public"
    exit 0 ;;
  *) echo 'Refusing to sign these Android assets. Check track and rebuild before cap sync.' >&2; exit 1 ;;
esac
set -- "$public"/assets/*.js
test -f "$1"
# Do not print minified source or keys. Fail closed on read errors too.
if LC_ALL=C grep -Eq '["'\'']test_[A-Za-z0-9]+["'\'']' "$@"; then
  echo 'Test Store key in closed Play assets.' >&2
  exit 1
else
  test "$?" = 1
fi
