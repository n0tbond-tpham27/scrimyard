#!/bin/bash
# Keeps the server on the version that is on the site. check (every five minutes, root): is there something new? Then the server finishes its matches and stops, and systemd starts it again.
# apply (before every start, user scrimyard): fetches the new version and tries it. If it does not start, the old one stays, and the new one is not tried again.
set -uo pipefail
OPT=${OPT:-/opt/scrimyard}; DATA=${DATA:-/var/lib/scrimyard}; BAD=$DATA/bad-version; export HOME=$DATA PATH=/opt/node/bin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
as() { if [ "$(id -u)" = 0 ]; then runuser -u scrimyard -- "$@"; else "$@"; fi; }
g() { as git -C "$OPT" "$@"; }
g fetch -q origin || exit 0; NEW=$(g rev-parse '@{upstream}') OLD=$(g rev-parse HEAD) || exit 0
[ "$NEW" = "$OLD" ] && exit 0; [ -f "$BAD" ] && [ "$(cat "$BAD")" = "$NEW" ] && exit 0
if [ "${1:-check}" = check ]; then
  # packed files, documents and tests are for the web page; the server only cares about these
  g diff --quiet HEAD '@{upstream}' -- server src vendor assets || { echo "new version ${NEW:0:8}: the server restarts after the running matches"; ${KILL:-systemctl kill -s SIGUSR2 --kill-whom=main scrimyard}; }; exit 0
fi
try() { ( cd "$OPT/server" && node --disable-warning=ExperimentalWarning try.mjs ); }
g reset -q --hard "$NEW" || exit 0; if ! g diff --quiet "$OLD" "$NEW" -- server/package-lock.json; then ( cd "$OPT/server" && npm ci --omit=dev --no-audit --no-fund --silent ) || true; fi
if try; then echo "now on ${NEW:0:8}"; rm -f "$BAD"; else echo "${NEW:0:8} does not start, back to ${OLD:0:8}"; echo "$NEW" > "$BAD"; g reset -q --hard "$OLD"; ( cd "$OPT/server" && npm ci --omit=dev --no-audit --no-fund --silent ) || true; fi
exit 0
