#!/bin/bash
# Turns a fresh Ubuntu 24.04 machine (Arm or Intel, for example Oracle Cloud Always Free) into the ranked server of Scrimyard. Run it again at any time: it repairs and changes nothing else.
#   git clone https://github.com/n0tbond-tpham27/scrimyard.git && sudo bash scrimyard/server/deploy/setup.sh
# It asks for the free host name (duckdns.org) and its token. Without questions: sudo HOST=name.duckdns.org TOKEN=... SITE=https://owner.github.io bash setup.sh
# What it sets up: Node.js 22 (nodejs.org, check sum compared), the game from GitHub in /opt/scrimyard, Caddy for https with a free certificate, start at boot, an update every five minutes when there is one
# (running matches are finished first), a copy of the ratings every day, the firewall of the machine, security updates of Ubuntu.
set -euo pipefail
say() { printf '\n\033[1m%s\033[0m\n' "$*"; }; die() { printf '\nIt stopped: %s\n' "$*" >&2; exit 1; }
trap 'printf "\nIt stopped in line %s. Send this line and the lines above to somebody who can help, then run it again.\n" "$LINENO" >&2' ERR
HERE=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd); APP=$(cd "$HERE/../.." && pwd); OPT=/opt/scrimyard; DATA=/var/lib/scrimyard; ETC=/etc/scrimyard; NODE_LINE=latest-v22.x
[ "$(id -u)" = 0 ] || die "run it with sudo"; . /etc/os-release; [ "${ID:-}" = ubuntu ] || [ "${ID:-}" = debian ] || die "this script is made for Ubuntu"
case "$(uname -m)" in aarch64|arm64) ARCH=arm64;; x86_64|amd64) ARCH=x64;; *) die "this processor is not known: $(uname -m)";; esac
SYSTEMD=1; [ -d /run/systemd/system ] || SYSTEMD=0 # tests run in a container without it
mkdir -p "$ETC"; chmod 755 "$ETC"; if [ -f "$ETC/setup.env" ]; then G_HOST=${HOST:-} G_TOKEN=${TOKEN:-} G_SITE=${SITE:-} G_REPO=${REPO:-}; . "$ETC/setup.env"; HOST=${G_HOST:-$HOST} TOKEN=${G_TOKEN:-$TOKEN} SITE=${G_SITE:-$SITE} REPO=${G_REPO:-$REPO}; fi # what is typed now counts more than what was saved
REPO=${REPO:-$(git -C "$APP" remote get-url origin 2>/dev/null || true)}; [ -n "$REPO" ] || die "start it from a copy made with git clone"
OWNER=$(printf '%s' "$REPO" | sed -nE 's#.*github\.com[:/]([^/]+)/.*#\1#p'); SITE=${SITE:-https://$(printf '%s' "$OWNER" | tr '[:upper:]' '[:lower:]').github.io}
if [ -z "${HOST:-}" ]; then say "Host name of this server, for example scrimyard.duckdns.org"; read -r -p "> " HOST </dev/tty; fi
HOST=$(printf '%s' "$HOST" | tr '[:upper:]' '[:lower:]' | sed -E 's#^https?://##; s#/.*$##'); printf '%s' "$HOST" | grep -Eq '^([a-z0-9-]+\.)+[a-z]{2,}$' || die "\"$HOST\" is not a host name"
if [ -z "${TOKEN:-}" ] && [[ $HOST == *.duckdns.org ]]; then say "Token from the top of the duckdns.org page (it stays on this machine; you do not see it while you paste)"; read -r -s -p "> " TOKEN </dev/tty; echo; fi
umask 077; printf 'HOST=%q\nTOKEN=%q\nSITE=%q\nREPO=%q\n' "$HOST" "${TOKEN:-}" "$SITE" "$REPO" > "$ETC/setup.env"; umask 022

say "1 of 8  Packages"; export DEBIAN_FRONTEND=noninteractive; apt-get update -q; apt-get install -qy ca-certificates curl git xz-utils unattended-upgrades >/dev/null
if ! command -v caddy >/dev/null; then apt-get install -qy caddy >/dev/null 2>&1 || die "this Ubuntu has no package \"caddy\". Take the image Ubuntu 24.04"; fi

say "2 of 8  Node.js"
if ! /opt/node/bin/node -e 'process.exit(+process.versions.node.split(".")[0] >= 22 ? 0 : 1)' 2>/dev/null; then
  T=$(mktemp -d); curl -fsSL --retry 6 --retry-delay 3 --retry-all-errors "https://nodejs.org/dist/$NODE_LINE/SHASUMS256.txt" -o "$T/sums"; F=$(sed -nE "s/^[0-9a-f]{64}  (node-v[0-9.]+-linux-$ARCH\.tar\.xz)$/\1/p" "$T/sums"); [ -n "$F" ] || die "nodejs.org has no file for $ARCH"
  curl -fsSL --retry 6 --retry-delay 3 --retry-all-errors "https://nodejs.org/dist/$NODE_LINE/$F" -o "$T/$F"; (cd "$T" && grep "  $F\$" sums | sha256sum -c --quiet) || die "the check sum of Node.js is wrong"; rm -rf /opt/node.new; mkdir /opt/node.new; tar -xJf "$T/$F" -C /opt/node.new --strip-components=1; rm -rf /opt/node; mv /opt/node.new /opt/node; rm -rf "$T"
fi; ln -sf /opt/node/bin/node /usr/local/bin/node; ln -sf /opt/node/bin/npm /usr/local/bin/npm; node -v

say "3 of 8  The game"; id scrimyard >/dev/null 2>&1 || useradd --system --home-dir "$DATA" --shell /usr/sbin/nologin scrimyard
install -d -o scrimyard -g scrimyard -m 750 "$DATA"; if [ ! -d "$OPT/.git" ]; then rm -rf "$OPT"; install -d -o scrimyard -g scrimyard "$OPT"; runuser -u scrimyard -- git clone -q "$REPO" "$OPT"; fi
runuser -u scrimyard -- env HOME="$DATA" PATH="$PATH" bash -c "cd '$OPT/server' && npm ci --omit=dev --no-audit --no-fund --silent"

say "4 of 8  Settings"
[ -f "$ETC/server.env" ] || cat > "$ETC/server.env" <<X
# Settings of the server, docs/SERVER.md. After a change: sudo systemctl restart scrimyard
NODE_ENV=production
HOST=127.0.0.1
PORT=8080
DATA_DIR=$DATA
STORE=sqlite
TRUST_PROXY=1
PUBLIC_URL=https://$HOST
ALLOW_ORIGIN=$SITE
KEEP_REPLAYS=1000
PUBLIC_MULTIPLAYER=0
X
sed -i -E "s#^PUBLIC_URL=.*#PUBLIC_URL=https://$HOST#; s#^ALLOW_ORIGIN=.*#ALLOW_ORIGIN=$SITE#" "$ETC/server.env"
if [ -n "${PUBLIC_MULTIPLAYER:-}" ]; then
  case "$PUBLIC_MULTIPLAYER" in 0|1) ;; *) die "PUBLIC_MULTIPLAYER must be 0 or 1" ;; esac
  sed -i '/^PUBLIC_MULTIPLAYER=/d' "$ETC/server.env"
  printf 'PUBLIC_MULTIPLAYER=%s\n' "$PUBLIC_MULTIPLAYER" >> "$ETC/server.env"
fi
install -m 755 "$OPT/server/deploy/update.sh" "$ETC/update.sh" 2>/dev/null || install -m 755 "$HERE/update.sh" "$ETC/update.sh"

say "5 of 8  Host name and https"
if [ -n "${TOKEN:-}" ]; then
  cat > "$ETC/duckdns.sh" <<'X'
#!/bin/bash
# tells duckdns.org the address of this machine. The token goes through standard input, so that it does not show up in the list of processes.
. /etc/scrimyard/setup.env; printf 'url = "https://www.duckdns.org/update?domains=%s&token=%s&ip="\n' "${HOST%.duckdns.org}" "$TOKEN" | curl -fsS --max-time 20 -K - | grep -q OK || { echo "duckdns.org did not accept the name or the token" >&2; exit 1; }
X
  chmod 700 "$ETC/duckdns.sh"; if [ "${SKIP_NET:-0}" = 0 ]; then "$ETC/duckdns.sh" || die "duckdns.org said no. Look at the name and the token on its page, then run this again: sudo rm $ETC/setup.env first"; fi
fi
cat > /etc/caddy/Caddyfile <<X
# https for the ranked server. Caddy fetches and renews the certificate by itself (Let's Encrypt or ZeroSSL). No access log: nobody's network address is written down.
$HOST {
	encode gzip
	reverse_proxy 127.0.0.1:8080
}
X
caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile >/dev/null 2>&1 || die "Caddy does not like its settings"

say "6 of 8  Start at boot, updates"
cat > /etc/systemd/system/scrimyard.service <<X
[Unit]
Description=Scrimyard ranked server
After=network-online.target
Wants=network-online.target
[Service]
User=scrimyard
EnvironmentFile=$ETC/server.env
WorkingDirectory=$OPT/server
ExecStartPre=-$ETC/update.sh apply
ExecStart=/opt/node/bin/node --disable-warning=ExperimentalWarning index.js
Restart=always
RestartSec=3
TimeoutStartSec=300
NoNewPrivileges=yes
ProtectSystem=strict
ReadWritePaths=$DATA $OPT
ProtectHome=yes
PrivateTmp=yes
PrivateDevices=yes
ProtectKernelTunables=yes
ProtectControlGroups=yes
RestrictSUIDSGID=yes
CapabilityBoundingSet=
[Install]
WantedBy=multi-user.target
X
cat > /etc/systemd/system/scrimyard-update.service <<X
[Unit]
Description=Looks for a new version of Scrimyard
[Service]
Type=oneshot
ExecStart=$ETC/update.sh check
X
printf '[Unit]\nDescription=Looks for a new version of Scrimyard every five minutes\n[Timer]\nOnBootSec=4min\nOnUnitActiveSec=5min\n[Install]\nWantedBy=timers.target\n' > /etc/systemd/system/scrimyard-update.timer
printf '[Unit]\nDescription=Tells duckdns.org the address of this machine\nAfter=network-online.target\n[Service]\nType=oneshot\nExecStart=%s/duckdns.sh\n' "$ETC" > /etc/systemd/system/scrimyard-name.service
printf '[Unit]\nDescription=Tells duckdns.org the address of this machine\n[Timer]\nOnBootSec=30s\nOnUnitActiveSec=1h\n[Install]\nWantedBy=timers.target\n' > /etc/systemd/system/scrimyard-name.timer

say "7 of 8  Firewall of the machine"
# Oracle's Ubuntu lets only SSH in. This opens the two doors for https, before the rule that refuses everything. The "security list" on Oracle's web page is a second wall: docs/RANKED_ONLINE.md
if [ -f /etc/iptables/rules.v4 ] && command -v iptables >/dev/null; then for P in 80 443; do iptables -C INPUT -p tcp --dport "$P" -m conntrack --ctstate NEW -j ACCEPT 2>/dev/null || iptables -I INPUT 1 -p tcp --dport "$P" -m conntrack --ctstate NEW -j ACCEPT; done; command -v netfilter-persistent >/dev/null && netfilter-persistent save >/dev/null 2>&1 || iptables-save > /etc/iptables/rules.v4; echo "opened 80 and 443"; elif command -v ufw >/dev/null && ufw status | grep -q active; then ufw allow 80/tcp >/dev/null; ufw allow 443/tcp >/dev/null; echo "opened 80 and 443 (ufw)"; else echo "nothing to open"; fi

say "8 of 8  How many matches at the same time?"
if [ ! -f "$DATA/capacity.json" ] && [ "${SKIP_CAPACITY:-0}" = 0 ]; then [ "$SYSTEMD" = 1 ] && systemctl stop scrimyard 2>/dev/null || true; runuser -u scrimyard -- env HOME="$DATA" DATA_DIR="$DATA" bash -c "cd '$OPT/server' && /usr/local/bin/node --disable-warning=ExperimentalWarning capacity.mjs" || echo "The measurement did not work. The server uses careful numbers instead."; else echo "measured before, or left out"; fi
if [ "$SYSTEMD" = 1 ]; then
  systemctl daemon-reload; systemctl enable -q scrimyard scrimyard-update.timer; systemctl restart scrimyard scrimyard-update.timer; [ -n "${TOKEN:-}" ] && systemctl enable -q --now scrimyard-name.timer; systemctl enable -q caddy; systemctl restart caddy
  for _ in $(seq 60); do curl -fs http://127.0.0.1:8080/healthz >/dev/null && break; sleep 1; done; curl -fs http://127.0.0.1:8080/healthz >/dev/null || die "the server did not start. Look here: sudo journalctl -u scrimyard -n 50"
  for _ in $(seq 45); do
    if curl -fs --max-time 5 "https://$HOST/healthz" >/dev/null; then
      say "Done. https://$HOST is running."
      if grep -qx 'PUBLIC_MULTIPLAYER=1' "$ETC/server.env"; then
        echo "Run the multiplayer pilot at https://$HOST, then publish that same URL as the public play link (docs/SERVER.md)."
      else
        echo "Last step: put https://$HOST in the server field of online.json on GitHub and commit."
      fi
      exit 0
    fi
    sleep 2
  done
  say "The server runs, but https://$HOST does not answer yet."; echo "Mostly the ports are still closed on the web page of the cloud: open 80 and 443 there (docs/RANKED_ONLINE.md, step 6), wait two minutes, open https://$HOST/healthz. It must say ok."
else say "Files are in place (no systemd here, so nothing was started)."; fi
