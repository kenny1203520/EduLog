# Environment variables

This page is the one reference for EduLog's environment variables. Each layer reads its environment in exactly one module:

| Layer | Reads env in | Validated |
|---|---|---|
| API (Express, `server/`) | `server/src/config/config.ts` (`loadConfig`, once at startup) | zod schema; the API refuses to start on bad config |
| Frontend dev server | `app/vite.config.ts` → `app/vite.security.ts` | parsed in code |
| Frontend container (nginx) | `app/nginx/docker-entrypoint.d/05-edulog-runtime.envsh` | shell, at container start |
| Release/extension scripts | `scripts/lib/env.mjs` helpers | `requireEnv` fails with the variable name |

Rules:

- Code outside these modules does not read `process.env` or `import.meta.env`.
- An empty value (`KEY=`) means "unset" everywhere.
- Lists are **comma-separated**. The one exception is `EDULOG_FRAME_ANCESTORS`, which is a CSP source list and so **space-separated**.
- Names stay stable. Compose maps the deployment-facing `EDULOG_*` names onto the names each container reads (table below). Supabase's own variables keep Supabase's names.

## Where to set them

| Running | File | Template |
|---|---|---|
| Docker Compose (all services) | root `.env` | root `.env.example` (Supabase upstream section + EduLog sections; checked in CI by `scripts/check-env-example.mjs`) |
| API with `npm run dev` | `server/.env`, overridden by `server/.env.local` (loaded with `--env-file-if-exists`) | `server/.env.example` |
| Frontend with `npm run dev` | `app/.env*` overrides root `.env*`; the shell overrides both | `app/.env.example` |

Only `VITE_*` keys ever reach the browser bundle. Never put a Supabase key or any secret in a `VITE_*` variable; CI rejects `VITE_SUPABASE_*`.

## Compose name mapping

The root `.env` key on the left becomes the container variable on the right.

| Root `.env` | `api` container | `edulog` (nginx) container |
|---|---|---|
| `EDULOG_COOKIE_SECRET` **(required)** | `COOKIE_SECRET` | |
| `EDULOG_WEB_BASE_URL` **(required)** | `EDULOG_WEB_BASE_URL` | `EDULOG_WEB_BASE_URL` (site URL for SEO and `runtime-config.js`) |
| `EDULOG_ALLOWED_ORIGINS` **(required in production)** | `API_ALLOWED_ORIGINS` | |
| `API_EXTENSION_ALLOWED_ORIGINS` | `API_EXTENSION_ALLOWED_ORIGINS` | fallback for `EDULOG_FRAME_ANCESTORS` |
| `ANON_KEY` (Supabase) | `SUPABASE_ANON_KEY` | |
| `SERVICE_ROLE_KEY` (Supabase) | `SUPABASE_SERVICE_ROLE_KEY` | |
| `JWT_SECRET` (Supabase) | `SUPABASE_JWT_SECRET` | |
| `EDULOG_SUPABASE_INTERNAL_URL` (`http://kong:8000`) | `SUPABASE_URL` | |
| `EDULOG_GOTRUE_INTERNAL_URL` (`http://auth:9999`) | `GOTRUE_INTERNAL_URL` | |
| `EDULOG_AUTH_PROVIDER_ADMIN_ENABLED` (`false`) | `AUTH_PROVIDER_ADMIN_ENABLED` | |
| `EDULOG_AUTH_PROVIDER_ALLOWED_ORIGINS` | `AUTH_PROVIDER_ALLOWED_ORIGINS` | |
| `EDULOG_AUTH_OUTBOUND_OAUTH_ENABLED` (`false`) | `AUTH_OUTBOUND_OAUTH_ENABLED` | also `GOTRUE_OAUTH_SERVER_ENABLED` in `auth` |
| `EDULOG_SUPABASE_REALTIME_URL` | `SUPABASE_REALTIME_URL` | |
| `EDULOG_COOKIE_SECURE` (`true`) | `COOKIE_SECURE` | |
| `NODE_ENV` (`production`) | `NODE_ENV` | |
| `RATE_LIMIT_STORE` (`supabase`) | `RATE_LIMIT_STORE` | |
| `EDULOG_API_BODY_LIMIT` (`1mb`) | `API_BODY_LIMIT` | `EDULOG_API_BODY_LIMIT` (converted to nginx units) |
| `EDULOG_API_RATE_LIMIT_PER_MINUTE` (`120`) | `API_RATE_LIMIT_PER_MINUTE` | |
| `EDULOG_API_AUTH_RATE_LIMIT_PER_MINUTE` (`10`) | `API_AUTH_RATE_LIMIT_PER_MINUTE` | |
| `EDULOG_API_TRUST_PROXY_HOPS` (`1`; the TLS overlays use `EDULOG_API_TRUST_PROXY_HOPS_BEHIND_TLS_PROXY`, default `2`) | `API_TRUST_PROXY_HOPS` | |
| `EDULOG_AI_SECRET_KEY` | `AI_SECRET_KEY` | |
| `EDULOG_PRESIDIO_ANALYZER_URL` | `PRESIDIO_ANALYZER_URL` | |
| `EDULOG_OPENAI_SIWC_CLIENT_ID` / `_SECRET` | `OPENAI_SIWC_CLIENT_ID` / `_SECRET` | |
| `EDULOG_API_UPSTREAM` (`api:3000`) | | `EDULOG_API_UPSTREAM` |
| `EDULOG_OPERATOR_NAME`, `EDULOG_CONTACT_EMAIL`, `EDULOG_PRIVACY_POLICY_URL`, `EDULOG_TERMS_URL`, `EDULOG_LEGAL_EFFECTIVE_DATE` | | same names |

These root `.env` keys configure Compose itself (images, ports, mounts, build arguments) or only the optional proxy overlays:

| Root `.env` | Used for |
|---|---|
| `EDULOG_PORT` (`4173`) | host port published for the frontend; nginx always listens on 4173 inside the container |
| `EDULOG_IMAGE_TAG` (`alpha`) | tag of the `edulog`, `edulog-api` and `edulog-presidio` images: an exact version, a channel (`alpha`, `beta`, `rc`) or `latest`. Replaces `EDULOG_API_IMAGE`; `docker-compose.build.yml` builds all three from source instead |
| `EDULOG_MIGRATE_USER` (`supabase_admin`) | `db-migrate` service: the database role that applies migrations. It must own, or be able to act as the owner of, the objects in schema `public`. Supabase's own services use `supabase_admin`, so existing databases are owned by it. Use `postgres` only after `supabase/utils/reassign-owner.sh` |
| `EDULOG_MIGRATE_ALLOW_DRIFT` (`false`) | `db-migrate` service: when `true`, schema differences from `supabase/migrations/schema-manifest.txt` are reported but do not stop the API from starting. Use only while investigating a hand-made change |
| `EDULOG_SSL_DIR` (`./ssl`) | host directory mounted at `/app/ssl` for TLS certificates |
| `EDULOG_PROXY_DOMAIN`, `EDULOG_PROXY_UPSTREAM_URL` | passed to the proxy container of the optional Caddy/nginx overlays under `supabase/` |
| `SUPABASE_PUBLIC_URL` | public Supabase Dashboard/Storage integrations; not passed to the EduLog API |
| `EDULOG_PRESIDIO_LANGUAGES` (`zh,en`) | languages the Presidio analyzer loads at start (`PRESIDIO_LANGUAGES` in the container); the image ships all 24, so changing it needs only a restart. An unknown code stops the container |

Supabase uses more aliases for its own services. For example, `SERVICE_ROLE_KEY` reaches Studio and Kong as `SUPABASE_SERVICE_KEY` and Storage as `SERVICE_KEY`. Those are upstream and are not changed here.

## Easily confused

- `EDULOG_ALLOWED_HOSTS` is the frontend's **Host header** allowlist (it defends against DNS rebinding). `EDULOG_ALLOWED_ORIGINS` is the **CORS** allowlist for the API. They are separate settings.
- "Which environment" is spelled per runtime: `NODE_ENV` (API) and Vite's `MODE`/`PROD` (frontend build).
- Without an origin allowlist, the API allows only the local Vite dev server (`localhost:5173`) outside production and **refuses to start** in production.

## Frontend cache on deployment

- Serve the SPA HTML and `/sw.js` with `Cache-Control: no-store`. The bundled frontend does this for the root and for routes that fall back to `/index.html`. Keep the year-long immutable cache for fingerprinted files under `/assets/`.
- With Cloudflare, bypass edge caching for `/sw.js`, `/index.html`, and SPA navigation URLs. After updating the frontend and API together, purge the previously cached Service Worker and HTML URLs. Verify the public response carries `Cache-Control: no-store` and Cloudflare does not report a cache hit for these URLs.
- In an open class or report tab, save pending edits before accepting the app update or reloading. In the updated class page, the one-off make-up form submits `makeup: true` to `POST /api/reports`. The deployed database must have migration `1000178`.

## API (`server/src/config/config.ts`)

| Variable | Required | Default | Notes |
|---|---|---|---|
| `NODE_ENV` | | `development` | `production` enforces HTTPS `EDULOG_WEB_BASE_URL`, `RATE_LIMIT_STORE=supabase`, non-empty `API_ALLOWED_ORIGINS` and `COOKIE_SECURE=true`, and refuses Supabase's demo anon/service-role keys, the example `JWT_SECRET`, and `REALTIME_DB_ENC_KEY=supabaserealtime` when that value reaches the API |
| `API_PORT` | | `3000` | |
| `EDULOG_WEB_BASE_URL` | yes | | HTTPS except localhost; no credentials, query or fragment |
| `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` | yes | | |
| `SUPABASE_JWT_SECRET`, `SUPABASE_JWT_ISSUER` | | | Local token checks for self-hosted Supabase |
| `SUPABASE_REALTIME_URL` | | `SUPABASE_URL` | |
| `COOKIE_SECRET` | yes | | at least 32 characters |
| `COOKIE_SECURE` | | `false` | Compose sets `true`; `false` is refused in production |
| `REALTIME_DB_ENC_KEY` | | | Optional; only checked, so production refuses the Supabase example value |
| `RATE_LIMIT_STORE` | | `supabase` | `memory` is refused in production |
| `API_BODY_LIMIT` | | `1mb` | Express/`bytes` syntax |
| `API_ALLOWED_ORIGINS` | in production | | exact origins, no wildcards or paths |
| `API_EXTENSION_ALLOWED_ORIGINS` | | | exact `chrome-extension://<32 a-p chars>` origins |
| `API_RATE_LIMIT_PER_MINUTE` | | `120` | |
| `API_AUTH_RATE_LIMIT_PER_MINUTE` | | `10` | login, password recovery and extension pairing; counted per client IP and per email |
| `API_TRUST_PROXY_HOPS` | | `1` | reverse proxies whose `X-Forwarded-For` entry is trusted for the client IP; `0` only when clients reach the API directly |
| `AI_SECRET_KEY` | | | 32 bytes as base64; AI credential storage is off without it |
| `PRESIDIO_ANALYZER_URL` | | | de-identification is off without it |
| `OPENAI_SIWC_CLIENT_ID`, `OPENAI_SIWC_CLIENT_SECRET` | | | Sign in with ChatGPT is hidden without them. OpenAI's endpoints are constants in code, not env |
| `GOTRUE_INTERNAL_URL` | | | optional GoTrue service root for the server-only OAuth authorize/callback bridge; Compose defaults to `http://auth:9999` |
| `AUTH_PROVIDER_ALLOWED_ORIGINS` | when `AUTH_PROVIDER_ADMIN_ENABLED=true` | | comma-separated exact HTTPS origins of the identity providers (Google, a self-hosted Authentik or Keycloak, ...). Login provider management stays off while it is empty; the settings page names the missing variable |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_ADMIN_EMAIL`, `SMTP_SENDER_NAME` | | `SMTP_PORT=587`, `SMTP_SENDER_NAME=EduLog` | GoTrue Auth mail and API pending-account notices. API notices are off without `SMTP_HOST` and `SMTP_ADMIN_EMAIL`; production must use a verified sender domain |
| `SYSTEM_OWNER_USER_ID` | for `npm run bootstrap:system-owner` | | uuid; read by that script only |

Test-only variables (suites skip when they are unset): `PRESIDIO_ANALYZER_URL`, `AI_TEST_OLLAMA_MODEL`, `AI_TEST_OLLAMA_URL`.

## Frontend

| Variable | Where | Default | Notes |
|---|---|---|---|
| `EDULOG_API_DEV_TARGET` | Vite dev server | `http://localhost:3000` | `/api` proxy target |
| `EDULOG_ALLOWED_HOSTS` | dev server + nginx | | comma-separated Host allowlist |
| `EDULOG_CSP_HEADER`, `EDULOG_HSTS_HEADER` | dev server + nginx | built-in policies (kept identical by `DockerRuntime.contract.spec.ts`) | |
| `EDULOG_FRAME_ANCESTORS` | dev server + nginx | `API_EXTENSION_ALLOWED_ORIGINS` | **space**-separated |
| `EDULOG_HTTP_ENABLED`, `EDULOG_HTTPS_ENABLED`, `EDULOG_HTTPS_REDIRECT`, `EDULOG_HTTPS_PORT` | nginx (HTTPS flag also in dev) | `true`, `false`, `false`, `4174` | |
| `EDULOG_SSL_CERT_PATH`, `EDULOG_SSL_KEY_PATH`, `EDULOG_SSL_CA_PATH` | dev server + nginx | `/app/ssl/fullchain.pem`, `/app/ssl/privkey.pem` | |
| `EDULOG_API_UPSTREAM`, `EDULOG_API_BODY_LIMIT` | nginx | `api:3000`, `1mb` | |
| `EDULOG_WEB_BASE_URL` | nginx | | public `http(s)://host[:port][/path]`; trailing slashes are dropped. Any other character (quotes, `&`, spaces) makes nginx ignore the value with a warning |
| `EDULOG_OPERATOR_NAME` | nginx | | who runs this site, shown on the legal pages. Unset shows a neutral "the operator of this site" |
| `EDULOG_CONTACT_EMAIL` | nginx | | contact address on the legal pages and footer; hidden when unset or not an email |
| `EDULOG_PRIVACY_POLICY_URL`, `EDULOG_TERMS_URL` | nginx | | `http(s)` URL of your own policy; the footer links there instead of the built-in page |
| `EDULOG_LEGAL_EFFECTIVE_DATE` | nginx | built-in date | `YYYY-MM-DD`. Also the cookie-consent version: changing it asks every visitor again |

### Site settings and SEO

At every start, the nginx entrypoint renders four files into `/etc/nginx/conf.d/edulog-site/` and serves them in place of the image's copies. The image's files under `/usr/share/nginx/html` stay unchanged, so a restart with new values always converges on them.

| File | What the entrypoint does | `Cache-Control` |
|---|---|---|
| `/runtime-config.js` | writes `window.__EDULOG_CONFIG__ = Object.freeze({...})` from the variables above as JSON strings. `"`, `\`, `<`, `>`, newlines and U+2028/U+2029 are escaped; other control characters are dropped. Unset variables are left out | `no-store` |
| `/index.html` | replaces `__EDULOG_SITE_URL__` in the canonical link, `og:url`, `og:image` and the JSON-LD block with `EDULOG_WEB_BASE_URL` | `no-store` |
| `/robots.txt`, `/sitemap.xml` | same substitution in the `Sitemap:` line and each `<loc>` | `public, max-age=3600` |

Without a valid `EDULOG_WEB_BASE_URL` these URLs become relative (`/`, `/sitemap.xml`). Search engines need absolute sitemap URLs, so set it on any public site. The browser app also sets the canonical link, `og:url` and `noindex` per route: it uses `EDULOG_WEB_BASE_URL` when set and the page origin otherwise, and marks signed-in routes and the 404 page `noindex`. With `npm run dev` the HTML keeps the literal placeholder until the app replaces the canonical link and `og:url` on load.

`/runtime-config.js` is a same-origin script, so the default `script-src 'self'` allows it. Browsers never execute the JSON-LD data block, so `script-src` does not apply to it. A custom `EDULOG_CSP_HEADER` must keep `'self'` in `script-src`.

The built-in privacy policy, terms and accessibility statement are templates, not legal advice. Review them with your own counsel, or point `EDULOG_PRIVACY_POLICY_URL` and `EDULOG_TERMS_URL` at your own documents.

## CI and release scripts

These run in GitHub Actions, and their names are set in the workflow files: `RELEASE_TAG`, `RELEASE_SHA`, `FRONTEND_DIGEST`, `API_DIGEST`, `GH_TOKEN`/`GITHUB_TOKEN`, `GITHUB_REPOSITORY`, `GITHUB_OUTPUT`, `CWS_*`, `BETA_*`/`STABLE_*`, `EXTENSION_*`. Actions also provides `GITHUB_SERVER_URL`, `GITHUB_REF_TYPE` and `GITHUB_REF_NAME`.

The workflow token reaches the scripts under two names: `github-release.mjs` reads `GH_TOKEN` (the name the `gh` CLI expects), and `store.mjs` reads `GITHUB_TOKEN`. Both are set from `github.token` at step level only. See `docs/deployment/release.md` and `docs/deployment/extension-release.md`.
