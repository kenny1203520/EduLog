#!/usr/bin/env bash
# Boots the production frontend image and checks the files its Nginx entrypoint
# renders at start: the <head> of index.html, robots.txt, sitemap.xml and
# runtime-config.js, with and without EDULOG_WEB_BASE_URL.
# Usage: scripts/frontend-site-smoke.sh [image]   (default edulog-release-smoke:frontend)
set -euo pipefail
export MSYS_NO_PATHCONV=1

image="${1:-edulog-release-smoke:frontend}"
name="edulog-site-smoke-${RANDOM}-$$"
site=https://edulog.example.test/school
cleanup() { docker rm -f "$name" >/dev/null 2>&1 || true; }
trap cleanup EXIT

fail() {
  echo "frontend site smoke: $*" >&2
  docker logs "$name" >&2 || true
  exit 1
}

start() {
  cleanup
  # The API is not running here, so the proxy points at a local address that
  # needs no DNS lookup when Nginx starts.
  docker run -d --name "$name" -e EDULOG_API_UPSTREAM=127.0.0.1:3000 "$@" "$image" >/dev/null
  for _ in $(seq 30); do
    docker exec "$name" wget -q -O /dev/null http://127.0.0.1:4173/healthz >/dev/null 2>&1 && return 0
    sleep 1
  done
  fail "the container did not become healthy"
}

get() { docker exec "$name" wget -q -O - "http://127.0.0.1:4173$1"; }
headers() { docker exec "$name" wget -S -O /dev/null "http://127.0.0.1:4173$1" 2>&1; }
has() { grep -qF -- "$2" <<<"$1" || fail "$3: missing $2"; }
lacks() { if grep -qF -- "$2" <<<"$1"; then fail "$3: unexpected $2"; fi; }

# With a site URL and operator details set.
start -e EDULOG_WEB_BASE_URL="$site/" \
  -e EDULOG_OPERATOR_NAME='Example School <Ops>' \
  -e EDULOG_CONTACT_EMAIL=office@example.test \
  -e EDULOG_LEGAL_EFFECTIVE_DATE=2026-01-01

index="$(get /)"
has "$index" "<link rel=\"canonical\" href=\"$site/\" />" index.html
has "$index" "<meta property=\"og:url\" content=\"$site/\" />" index.html
has "$index" "<meta property=\"og:image\" content=\"$site/og-image.png\" />" index.html
has "$index" "\"url\": \"$site/\"" index.html
has "$index" '<script src="/runtime-config.js"' index.html
lacks "$index" __EDULOG_SITE_URL__ index.html
# A deep link gets the same rendered shell.
[[ "$(get /dashboard/classrooms)" == "$index" ]] || fail "SPA fallback differs from /"

robots="$(get /robots.txt)"
has "$robots" "Sitemap: $site/sitemap.xml" robots.txt
has "$robots" 'Disallow: /dashboard' robots.txt
has "$robots" 'Disallow: /api/' robots.txt
lacks "$robots" __EDULOG_SITE_URL__ robots.txt
has "$(headers /robots.txt)" 'Cache-Control: public, max-age=3600' 'robots.txt headers'

sitemap="$(get /sitemap.xml)"
for path in / /privacy /terms /accessibility; do
  has "$sitemap" "<loc>$site$path</loc>" sitemap.xml
done
lacks "$sitemap" __EDULOG_SITE_URL__ sitemap.xml

config="$(get /runtime-config.js)"
has "$config" "window.__EDULOG_CONFIG__ = Object.freeze({" runtime-config.js
has "$config" "\"siteUrl\":\"$site\"" runtime-config.js
# '<' and '>' are escaped so the value cannot close a script element.
has "$config" '"operatorName":"Example School \u003cOps\u003e"' runtime-config.js
has "$config" '"contactEmail":"office@example.test"' runtime-config.js
has "$config" '"legalEffectiveDate":"2026-01-01"' runtime-config.js
lacks "$config" privacyPolicyUrl runtime-config.js
has "$(headers /runtime-config.js)" 'Cache-Control: no-store' 'runtime-config.js headers'

# Without a site URL the links stay relative and the config is empty.
start
index="$(get /)"
has "$index" '<link rel="canonical" href="/" />' 'index.html (no site URL)'
lacks "$index" __EDULOG_SITE_URL__ 'index.html (no site URL)'
has "$(get /robots.txt)" 'Sitemap: /sitemap.xml' 'robots.txt (no site URL)'
has "$(get /sitemap.xml)" '<loc>/privacy</loc>' 'sitemap.xml (no site URL)'
[[ "$(get /runtime-config.js)" == 'window.__EDULOG_CONFIG__ = Object.freeze({});' ]] \
  || fail "runtime-config.js is not empty without settings"

# An invalid site URL is ignored rather than written into the page.
start -e EDULOG_WEB_BASE_URL='javascript:alert(1)'
lacks "$(get /)" 'javascript:' 'index.html (invalid site URL)'
lacks "$(get /runtime-config.js)" siteUrl 'runtime-config.js (invalid site URL)'

echo 'Frontend head, robots.txt, sitemap.xml and runtime-config.js passed.'
