#!/usr/bin/env bash
# Installs deploy/nginx-soldirectory.conf as the live nginx site for directory.solbusinessconsultant.com.au, keeping the HTTPS
# certificate lines, and checks the result. Run on the server as root, after `git pull` and `npm run build -w apps/web`:
#
#   bash /var/www/soldirectory/deploy/apply-nginx-soldirectory.sh
#
# Why it exists: the repo file is written for plain HTTP, and the live file has to carry the certificate lines too, so the two kept
# drifting apart. When the live file lost its rules (sitemap.xml and the page routes were answered with the empty app shell) nothing in
# the site's own code could notice. This script rebuilds the live file from the repo file every time, so they cannot drift.
#
# Safe by design: it saves the current file first, tests the new one with `nginx -t`, and puts the old file back if the test fails.
# Set DRY_RUN=1 to only print the file it would install.
set -euo pipefail

DOMAIN="${DOMAIN:-directory.solbusinessconsultant.com.au}"
APP="${APP:-/var/www/soldirectory}"
SRC="${SRC:-$APP/deploy/nginx-soldirectory.conf}"
LIVE="${LIVE:-/etc/nginx/sites-available/soldirectory}"
CERT="${CERT:-/etc/letsencrypt/live/$DOMAIN}"
SNIPPET="${SNIPPET:-/etc/nginx/snippets/soldirectory-basic-headers.conf}"

render() {
  # 1. HTTPS instead of plain HTTP, with the same certificate lines certbot wrote; the server IP is dropped from server_name.
  # 2. Wherever the repo file includes the generated security headers, also include the basic headers (HSTS and friends), because nginx
  #    does not inherit add_header into a location that sets its own.
  sed \
    -e "s|^    listen 80;|    listen 443 ssl;\n    listen [::]:443 ssl;\n    ssl_certificate $CERT/fullchain.pem;\n    ssl_certificate_key $CERT/privkey.pem;\n    include /etc/letsencrypt/options-ssl-nginx.conf;\n    ssl_dhparam /etc/letsencrypt/ssl-dhparams.pem;|" \
    -e "s|^    server_name .*|    server_name $DOMAIN www.$DOMAIN;|" \
    -e "s|^\( *\)include $APP/apps/web/dist/security-headers.conf;|&\n\1include $SNIPPET;|" \
    "$SRC"
  printf '\nserver {\n    listen 80;\n    listen [::]:80;\n    server_name %s www.%s;\n    return 301 https://$host$request_uri;\n}\n' "$DOMAIN" "$DOMAIN"
}

if [ "${DRY_RUN:-}" = "1" ]; then render; exit 0; fi

[ "$(id -u)" = "0" ] || { echo "Run as root."; exit 1; }
[ -f "$SRC" ] || { echo "Missing $SRC. Run git pull first."; exit 1; }
[ -f "$CERT/fullchain.pem" ] || { echo "No certificate at $CERT. Not changing anything."; exit 1; }
[ -f "$APP/apps/web/dist/security-headers.conf" ] || { echo "Missing $APP/apps/web/dist/security-headers.conf. Run: npm run build -w apps/web"; exit 1; }

BACKUP="/root/nginx-soldirectory-before-$(date +%Y%m%d-%H%M%S)"
cp -L "$LIVE" "$BACKUP"
echo "Saved the current file to $BACKUP"

cat > "$SNIPPET" <<'EOF'
# Basic response headers for directory.solbusinessconsultant.com.au (installed by deploy/apply-nginx-soldirectory.sh).
# The Content-Security-Policy and Permissions-Policy come from the generated dist/security-headers.conf instead.
add_header Strict-Transport-Security "max-age=31536000" always;
add_header X-Content-Type-Options "nosniff" always;
add_header X-Frame-Options "SAMEORIGIN" always;
add_header Referrer-Policy "strict-origin-when-cross-origin" always;
EOF

TMP="$(mktemp)"
render > "$TMP"
cp "$TMP" "$LIVE"
rm -f "$TMP"

if nginx -t; then
  systemctl reload nginx
  echo "nginx reloaded."
else
  echo "nginx rejected the new file. Putting the old one back."
  cp "$BACKUP" "$LIVE"
  nginx -t && systemctl reload nginx
  exit 1
fi

echo
echo "Checks (each should show the expected type):"
check() { printf '%-34s ' "$1"; curl -sk --resolve "$DOMAIN:443:127.0.0.1" -o /dev/null -w '%{http_code} %{content_type}\n' "https://$DOMAIN$1"; }
check /sitemap.xml            # 200 application/xml
check /sitemap-pages.xml      # 200 application/xml
check /ndis-providers         # 200 text/html (a real page, not the shell)
check /about                  # 200 text/html, no redirect to /about/
check /privacy                # 200 text/html
check /robots.txt             # 200 text/plain
check /BingSiteAuth.xml       # 200 text/xml
check /api/health             # 200 application/json
