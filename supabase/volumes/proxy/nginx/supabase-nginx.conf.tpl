upstream api_gw_upstream {
    server api-gw:8000;
    keepalive 2;
}

# Envoy reads a backslash as a path separator and nginx does not, so a forwarded
# prefix such as /auth/v1/..\ could climb back into Studio without a login.
# Forwarded paths must not contain one, or an encoded slash or dot segment.
map $request_uri $gateway_path_unsafe {
    default 0;
    "~^[^?]*(\\\\|%5[Cc]|%2[Ff]|%2[Ee])" 1;
}

server {
    listen 443 ssl;
    listen [::]:443 ssl;
    http2 on;

    server_name ${PROXY_DOMAIN};
    server_tokens off;

    proxy_http_version 1.1;

    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $remote_addr;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_set_header X-Forwarded-Host $http_host;
    proxy_set_header X-Forwarded-Port $server_port;

    ssl_certificate /etc/letsencrypt/live/${PROXY_DOMAIN}/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/${PROXY_DOMAIN}/privkey.pem;
    ssl_trusted_certificate /etc/letsencrypt/live/${PROXY_DOMAIN}/chain.pem;

    ssl_dhparam /etc/letsencrypt/dhparams/dhparam.pem;

    ssl_session_cache shared:SSL:10m;
    ssl_session_timeout 10m;

    # Prevent 502 errors from large Supabase auth cookies
    large_client_header_buffers 4 16k;
    proxy_buffer_size 128k;
    proxy_buffers 4 256k;
    proxy_busy_buffers_size 256k;

    location / {
        auth_basic "supabase";
        auth_basic_user_file /etc/nginx/user_conf.d/dashboard-passwd;

        proxy_pass http://studio:3000;
    }

    # Application data is reachable only through EduLog's own API, so the data
    # routes are refused. /sso has no gateway route: Envoy would pass it to
    # Studio without a login.
    location /rest {
        return 404;
    }

    location /graphql {
        return 404;
    }

    location /realtime {
        return 404;
    }

    location /mcp {
        return 404;
    }

    location /sso {
        return 404;
    }

    # Sign-in: GoTrue callbacks, the OAuth server and SAML.
    location /auth/v1/ {
        if ($gateway_path_unsafe) { return 404; }
        if ($request_uri !~ "^/auth/v1/") { return 404; }
        proxy_pass http://api_gw_upstream;
    }

    # Studio's browser file manager uploads and previews through this route.
    location /storage/v1/ {
        if ($gateway_path_unsafe) { return 404; }
        if ($request_uri !~ "^/storage/v1/") { return 404; }
        proxy_pass http://api_gw_upstream;

        proxy_buffering off;
        proxy_request_buffering off;

        chunked_transfer_encoding off;

        client_max_body_size 0;
    }

    location = /.well-known/oauth-authorization-server/auth/v1 {
        if ($gateway_path_unsafe) { return 404; }
        proxy_pass http://api_gw_upstream;
    }
}

server {
    listen 443 ssl;
    listen [::]:443 ssl;
    http2 on;

    server_name ${EDULOG_PROXY_DOMAIN};
    server_tokens off;

    proxy_http_version 1.1;

    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $remote_addr;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_set_header X-Forwarded-Host $http_host;
    proxy_set_header X-Forwarded-Port $server_port;

    ssl_certificate /etc/letsencrypt/live/${EDULOG_PROXY_DOMAIN}/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/${EDULOG_PROXY_DOMAIN}/privkey.pem;
    ssl_trusted_certificate /etc/letsencrypt/live/${EDULOG_PROXY_DOMAIN}/chain.pem;

    ssl_dhparam /etc/letsencrypt/dhparams/dhparam.pem;

    ssl_session_cache shared:SSL:10m;
    ssl_session_timeout 10m;

    add_header Strict-Transport-Security "${EDULOG_HSTS_HEADER}" always;
    add_header Content-Security-Policy "${EDULOG_CSP_HEADER}" always;
    proxy_hide_header Strict-Transport-Security;
    proxy_hide_header Content-Security-Policy;
    proxy_ssl_server_name on;
    proxy_ssl_verify off;

    location = /api/auth/bridge/callback {
        access_log off;
        error_log /dev/null emerg;
        proxy_pass ${EDULOG_PROXY_UPSTREAM_URL};
    }

    location = /api/auth/session/callback {
        access_log off;
        error_log /dev/null emerg;
        proxy_pass ${EDULOG_PROXY_UPSTREAM_URL};
    }

    location = /api/auth/sso/saml/acs {
        access_log off;
        error_log /dev/null emerg;
        proxy_pass ${EDULOG_PROXY_UPSTREAM_URL};
    }

    location = /api/auth/oauth/callback {
        access_log off;
        error_log /dev/null emerg;
        proxy_pass ${EDULOG_PROXY_UPSTREAM_URL};
    }

    location = /api/auth/identities/callback {
        access_log off;
        error_log /dev/null emerg;
        proxy_pass ${EDULOG_PROXY_UPSTREAM_URL};
    }

    location = /api/auth/confirm {
        # Email confirmation and recovery URLs carry a single-use token_hash query.
        access_log off;
        error_log /dev/null emerg;
        proxy_pass ${EDULOG_PROXY_UPSTREAM_URL};
    }

    location / {
        proxy_pass ${EDULOG_PROXY_UPSTREAM_URL};
    }
}
