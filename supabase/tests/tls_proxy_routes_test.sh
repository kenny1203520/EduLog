#!/usr/bin/env bash
# Runs the Caddy and nginx TLS overlays' configs in front of the real Envoy
# gateway, with a stub behind it, and checks which requests get through.
set -euo pipefail
export MSYS_NO_PATHCONV=1

# Docker needs native paths when this runs under Git Bash.
native() { if command -v cygpath >/dev/null; then cygpath -m "$1"; else printf '%s' "$1"; fi; }

root="$(native "$PWD")"
proxy_dir="${PROXY_DIR:-$root/supabase/volumes/proxy}"
envoy_dir="$root/supabase/volumes/api/envoy"
envoy_image="$(grep -om1 'envoyproxy/envoy:[^[:space:]]*' docker-compose.yml)"
nginx_image="$(grep -om1 'jonasal/nginx-certbot:[^[:space:]]*' supabase/docker-compose.nginx.yml)"

prefix="edulog-proxy-test-${GITHUB_RUN_ID:-local}-$$"
tmp="$(mktemp -d "${RUNNER_TEMP:-${TMPDIR:-/tmp}}/${prefix}.XXXXXX")"
work="$(native "$tmp")"

cleanup() {
  docker rm -f "$prefix-stub" "$prefix-gw" "$prefix-caddy" "$prefix-nginx" >/dev/null 2>&1 || true
  docker network rm "$prefix" >/dev/null 2>&1 || true
  rm -rf "$tmp"
}
trap cleanup EXIT

cat >"$tmp/stub.Caddyfile" <<'EOF'
:3000 {
	respond "upstream=studio"
}
:9999 {
	respond "upstream=auth"
}
:5000 {
	respond "upstream=storage"
}
EOF
tr -d '\r' <"$envoy_dir/docker-entrypoint.sh" >"$tmp/envoy-entrypoint.sh"
openssl req -x509 -newkey rsa:2048 -nodes -days 1 -subj /CN=localhost \
  -keyout "$work/key.pem" -out "$work/cert.pem" 2>/dev/null
openssl dhparam -dsaparam -out "$work/dhparam.pem" 2048 2>/dev/null
password_hash="$(docker run --rm caddy:2 caddy hash-password --plaintext test-password)"

docker network create "$prefix" >/dev/null
docker run --detach --name "$prefix-stub" --network "$prefix" \
  --network-alias studio --network-alias auth --network-alias storage \
  --volume "$work/stub.Caddyfile:/etc/caddy/Caddyfile:ro" \
  caddy:2 >/dev/null
docker run --detach --name "$prefix-gw" --network "$prefix" --network-alias api-gw \
  --env ANON_KEY=anon --env SERVICE_ROLE_KEY=service --env SUPABASE_PUBLIC_URL=https://studio.test \
  --volume "$envoy_dir/envoy.yaml:/etc/envoy/envoy.yaml:ro" \
  --volume "$envoy_dir/cds.yaml:/etc/envoy/cds.yaml:ro" \
  --volume "$envoy_dir/lds.template.yaml:/etc/envoy/lds.template.yaml:ro" \
  --volume "$work/envoy-entrypoint.sh:/envoy-entrypoint.sh:ro" \
  --entrypoint sh "$envoy_image" /envoy-entrypoint.sh >/dev/null
docker run --detach --name "$prefix-caddy" --network "$prefix" --publish 127.0.0.1::8081 \
  --volume "$proxy_dir/caddy/Caddyfile:/etc/caddy/Caddyfile:ro" \
  --env "PROXY_DOMAIN=http://studio.test:8081" \
  --env "EDULOG_PROXY_DOMAIN=http://app.test:8080" \
  --env "EDULOG_PROXY_UPSTREAM_URL=https://127.0.0.1:9" \
  --env "EDULOG_HSTS_HEADER=max-age=31536000" \
  --env "EDULOG_CSP_HEADER=default-src 'self'" \
  --env "PROXY_AUTH_USERNAME=ci" \
  --env "PROXY_AUTH_PASSWORD=$password_hash" \
  caddy:2 >/dev/null
docker run --detach --name "$prefix-nginx" --network "$prefix" --publish 127.0.0.1::443 \
  --volume "$proxy_dir/nginx/supabase-nginx.conf.tpl:/etc/nginx/supabase-nginx.conf.tpl:ro" \
  --volume "$work:/test:ro" \
  --env PROXY_DOMAIN=studio.test \
  --env EDULOG_PROXY_DOMAIN=app.test \
  --env EDULOG_PROXY_UPSTREAM_URL=https://127.0.0.1:9 \
  --env EDULOG_HSTS_HEADER=max-age=31536000 \
  --env "EDULOG_CSP_HEADER=default-src 'self'" \
  --entrypoint bash "$nginx_image" -c '
    set -e
    for domain in "$PROXY_DOMAIN" "$EDULOG_PROXY_DOMAIN"; do
      live="/etc/letsencrypt/live/$domain"
      mkdir -p "$live"
      cp /test/cert.pem "$live/fullchain.pem"
      cp /test/cert.pem "$live/chain.pem"
      cp /test/key.pem "$live/privkey.pem"
    done
    mkdir -p /etc/letsencrypt/dhparams /etc/nginx/user_conf.d
    cp /test/dhparam.pem /etc/letsencrypt/dhparams/dhparam.pem
    printf "ci:%s\n" "$(openssl passwd -apr1 test-password)" >/etc/nginx/user_conf.d/dashboard-passwd
    envsubst "\$PROXY_DOMAIN \$EDULOG_PROXY_DOMAIN \$EDULOG_PROXY_UPSTREAM_URL \$EDULOG_HSTS_HEADER \$EDULOG_CSP_HEADER" \
      </etc/nginx/supabase-nginx.conf.tpl >/etc/nginx/conf.d/default.conf
    exec nginx -g "daemon off;"' >/dev/null

failures=0

# request TARGET [curl options]: prints "<status> <body>". The target is sent
# byte for byte, so backslashes and dot segments reach the proxy unchanged.
request() {
  local target="$1"
  shift
  curl --silent --insecure --max-time 5 --request-target "$target" \
    --write-out '\n%{http_code}' "$@" "$base/" 2>/dev/null |
    awk 'NR > 1 { body = body prev } { prev = $0 } END { print prev " " body }'
}

expect() {
  local want="$1" target="$2" got
  shift 2
  got="$(request "$target" "$@" || true)"
  if [[ "$want" == 200:* ]]; then
    [[ "$got" == "200 upstream=${want#200:}" ]] && return
  else
    [[ "$got" == "$want "* ]] && return
  fi
  echo "FAIL $proxy: $target $* -> ${got:0:120} (want $want)" >&2
  failures=$((failures + 1))
}

for proxy in caddy nginx; do
  if [[ "$proxy" == caddy ]]; then
    address="$(docker port "$prefix-caddy" 8081/tcp | head -1)"
    base="http://studio.test:${address##*:}"
    connect=(--connect-to "::127.0.0.1:${address##*:}")
  else
    address="$(docker port "$prefix-nginx" 443/tcp | head -1)"
    base="https://studio.test:${address##*:}"
    connect=(--connect-to "::127.0.0.1:${address##*:}")
  fi

  for _ in $(seq 1 30); do
    [[ "$(request /auth/v1/verify "${connect[@]}" || true)" == "200 upstream=auth" ]] && break
    sleep 1
  done

  # Sign-in routes are forwarded without a proxy login.
  for target in \
    '/auth/v1/verify?token=x&redirect_to=https%3A%2F%2Fapp.test%2Fa%5Cb' \
    /auth/v1/callback \
    /auth/v1/authorize \
    /auth/v1/oauth/authorize \
    /auth/v1/.well-known/jwks.json \
    /auth/v1/.well-known/openid-configuration \
    /auth/v1/sso/saml/metadata \
    /.well-known/oauth-authorization-server/auth/v1; do
    expect 200:auth "$target" "${connect[@]}"
  done
  expect 200:auth /auth/v1/sso/saml/acs "${connect[@]}" --request POST
  expect 200:auth /auth/v1/token "${connect[@]}" --request POST --header 'apikey: anon'
  expect 200:storage /storage/v1/bucket "${connect[@]}"

  # Data routes are refused, with or without an API key.
  for target in /rest /rest/v1/ /rest/v1/students /graphql/v1 /realtime/v1/websocket \
    /realtime/v1/api/broadcast /mcp /sso/x; do
    expect 404 "$target" "${connect[@]}" --header 'apikey: anon'
  done

  # A forwarded prefix must not climb back into Studio or a data route.
  for target in \
    '/sso/..\api/platform/pg-meta/default/query' \
    '/auth/v1/..\..\api/platform/pg-meta/default/query' \
    '/auth/v1/..%5C..%5Capi/platform/pg-meta/default/query' \
    '/auth/v1/%2e%2e\%2E%2E\rest/v1/students' \
    '/storage/v1/..\..\api/platform/pg-meta/default/query' \
    '/storage/v1/..\..\rest/v1/students'; do
    expect 404 "$target" "${connect[@]}" --request POST --header 'apikey: anon'
  done

  # Studio stays behind the proxy login.
  for target in / /api/platform/profile /authx '/auth/v1/../../api/platform/profile'; do
    expect 401 "$target" "${connect[@]}"
  done
  expect 200:studio /api/platform/profile "${connect[@]}" --user ci:test-password
  expect 200:studio /project/default "${connect[@]}" --user ci:test-password
done

if ((failures > 0)); then
  docker logs "$prefix-caddy" 2>&1 | tail -5
  docker logs "$prefix-nginx" 2>&1 | tail -5
  docker logs "$prefix-gw" 2>&1 | tail -5
  echo "$failures TLS proxy route checks failed" >&2
  exit 1
fi

echo "Caddy and nginx refuse the data routes, forward sign-in routes, and keep Studio behind its login."
