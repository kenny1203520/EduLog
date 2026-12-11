# Security review — November 2026

This review covers the whole repository at `develop` 90f271fd: API (`server/`), Vue app (`app/`), browser extension, Supabase migrations and Compose files, Docker images, and CI. It combines a manual code review with these scanners:

- `npm audit` and osv-scanner: dependency advisories.
- gitleaks: secrets, across the full git history.
- trivy: HIGH and CRITICAL vulnerabilities in the release images.

SonarCloud had one open issue, `shell:S7688` in `scripts/release-image-smoke.sh:50`; it is fixed in this branch.

**Result:** no Critical or High findings in the application code. The highest code findings are Medium. The fixes are split across pull requests by severity:

- `fix/security-hardening-p1` (this branch): exploitable Medium findings and the Sonar issue.
- Separate batches: the extension pairing confirmation, session policy, CSP tightening, Low findings, CI scanning, and the UI/UX audit.

## Existing controls

These are already in place and were confirmed during the review:

- **Session auth:** httpOnly session cookies, double-submit CSRF tokens with timing-safe comparison, and local JWT verification followed by GoTrue confirmation.
- **Authorization:** checks run in the API (`authorizeResource` / `authorizeCollection`), and the database checks them again with RLS and `has_api_permission`. Every SECURITY DEFINER function sets `search_path`. `1000167` revokes privileges from `anon`.
- **HTTP hardening:**
  - helmet.
  - An exact-match CORS allowlist; production refuses to start without one.
  - A 1 MB body limit.
  - Error bodies with no stack traces or database messages.
  - Log redaction.
  - `Cache-Control: private, no-store`.
  - CSP, HSTS and frame headers in nginx.
- **Outbound requests:** provider discovery is allowlisted and refuses redirects. Personal Ollama endpoints are limited to public IPs with DNS pinning. Return URLs are restricted.
- **Extension:** tokens are stored as hashes, bound to an origin, and expire. Realtime tickets are sealed, single-use, and expire after 30 seconds. `postMessage` checks the origin on both sides.
- **CI:** actions are pinned by commit SHA, there is no `pull_request_target`, and workflow inputs pass through `env:`.

## Findings fixed in `fix/security-hardening-p1`

| ID | Severity | Finding | Fix |
| --- | --- | --- | --- |
| S1 | Major (Sonar) | `test -n` in a bash script (`shell:S7688`) | `[[ -n "$asset" ]]` |
| M1 | Medium | `trust proxy` was unset, so `req.ip` was the frontend nginx. Every anonymous caller shared one 120/min bucket for login, recovery and pairing, so one client could lock everyone out. The bucket key also used the raw path, so changing an id in the URL gave a fresh allowance. | `API_TRUST_PROXY_HOPS` (default 1; the TLS overlays set 2). A strict per-IP and per-email limiter (`API_AUTH_RATE_LIMIT_PER_MINUTE`, default 10) on `/api/auth/login`, `/api/auth/recover` and `/api/extension/pair-requests`. Anonymous buckets now use the route template. |
| M2 | Medium | Supavisor published 5432 and 6543 on every host interface in the base Compose file. | Bound to `${EDULOG_POOLER_BIND_ADDRESS:-127.0.0.1}`. |
| M3 | Medium | The API accepted `javascript:` and other non-http(s) values in `external_link` (`z.url()` accepts any scheme `new URL()` parses), and several views bound the value directly to `href`. The production CSP blocks inline script, which limits the impact. | The API accepts only http(s) (`server/src/routes/rest/externalLink.ts`). Migration `1000182` clears non-http(s) values and adds validated `*_external_link_http_check` constraints. Every `external_link` anchor goes through `safeExternalHref`. |
| M4 | Medium | A class-session-scoped `teaching.teachers.delete` grant could delete a teacher who also teaches in other class sessions. Deletion uses the service role. | A delete now needs the grant on every class session the teacher is assigned to. Non-destructive actions are unchanged. |

## Scanner results

| Scanner | Scope | Result |
| --- | --- | --- |
| gitleaks 8.24.2 | full history, 1,456 commits | 23 hits, all false positives (see below) |
| npm audit (`--omit=dev`) | root, `app`, `server` | `app`: 8 high, all from one advisory; root and `server`: 0 |
| osv-scanner 2.0.2 | three lockfiles | picomatch GHSA-fc5q-39xc-vjpf, glob GHSA-3g3m-2fjr-6pw4, minimatch GHSA-g3hv-75wg-m249 |
| trivy 0.65.0 | `frontend` and `api` release images (Alpine 3.24) | 0 HIGH or CRITICAL |
| trivy 0.65.0 | `presidio` release image (Debian 13.3) | before: 9 CRITICAL and about 230 HIGH findings from the upstream base, most with fixes available. After the fix: 0 HIGH or CRITICAL with a fix available (`--ignore-unfixed`), and `release-image-smoke.sh` passes |

**gitleaks false positives:**

- `.env.example`, `supabase/.env.example` and the removed `app/src/lib/supabase.ts` contain the public Supabase demo keys (`iss: supabase-demo`). The server should refuse these keys in production; that is listed as Low below.
- CI placeholder cookie secrets in `.github/workflows/api-service.yml`.
- Test fixtures.
- UI code in `extension/history-workbench.js`.

No real credential was found in history, so nothing needs rotating.

**Presidio image.** The upstream base `mcr.microsoft.com/presidio-analyzer:2.2.362` is the newest tag. It ships unpatched Debian packages and outdated Python packages. The Debian packages include openssl, gnutls, curl, krb5, util-linux, perl and brotli. The Python packages include anyio, certifi, cryptography, urllib3 and msgpack, plus Poetry and its dependencies dulwich and virtualenv. The analyzer has no published port; only the API reaches it, on the internal network. The Dockerfile now:

- applies the Debian security updates;
- upgrades the vulnerable runtime Python packages to their first fixed releases;
- removes Poetry, dulwich and virtualenv.

`start.sh` runs gunicorn directly, since Poetry only wrapped it and creates no virtualenv here. What remains is only findings Debian has not fixed yet. Bump the base digest and re-scan whenever Microsoft publishes a new tag.

**Dependency advisories.** All of them come from glob-matching libraries that only run at build time: Vite, the `vue-router` build plugin, vitest, workbox-build and vue-tsc. Patterns come from the repository, not from users, so the ReDoS conditions cannot be reached at run time. No patched picomatch has been released yet (4.0.7 is the latest). `npm audit fix` suggests downgrading to Vite 6, which is not acceptable. Revisit when picomatch publishes a fix; Dependabot will open the update.

## Remaining work

Re-checked against `develop` a3341653 on 2026-12-11.

**Low**

- `vue-toastification@2.0.0-rc.5` is an unmaintained release candidate.

**Accepted / informational**

- Token and account-status caches last up to 30 seconds after a revocation.
- `/api/openapi.json` is public.
- The CORS preflight method list omits `PUT`. The only `PUT` route, `/api/copy-templates/...`, is called from the same origin by the web app, so no preflight is involved.

## Closed since the review

| Finding | Where it was fixed |
| --- | --- |
| Extension pairing consent phishing (Medium) | #112: a six-digit code shown on the extension and the approval page; requests expire and are single-use |
| Sessions had no idle timeout | #112: 8 idle hours, 30-day absolute cap |
| CSP `connect-src https: wss:` and `img-src https:` | #112: `connect-src 'self'` and `img-src 'self' data: blob:` in `vite.security.ts`, the nginx entrypoint and the Caddy and nginx Compose overlays |
| AI output inserted into Tiptap as HTML | #112: `insertText` inserts text nodes in `TextEditor.vue` and `CollaborativeTextEditor.vue`. Report templates go through `insertContent` as structured content, not HTML strings |
| Production starts with demo Supabase keys, `DB_ENC_KEY=supabaserealtime` or `COOKIE_SECURE=false` | #112: `server/src/config/config.ts` refuses all of them |
| `only_unlinked=false` coerced to `true` | #112 |
| Teacher create passed the raw body | #112: creates from the validated body |
| Login page showed raw server messages | #112: fixed translated messages |
| Extension `frontendBase()` allowed `http:` on any host | #112: plain http only on localhost |
| `.gitignore` missed `supabase/volumes/functions/` and `storage/` | #112 |
| API runtime on the `-dev` base, images pinned by tag | #112 for `server/` and `docker/presidio/`; #137 for `app/` |
| Logout kept local drafts when the API call failed | #112: `useAuthStore.signOut` clears drafts in a `finally` block; covered by `useAuthStore.spec.ts` |
| `rbac_policy_epoch` had no RLS | #112: migration `1000183_security_hardening_p2` |
| CI scanning | gitleaks and `npm audit` in `security-scan.yml`, a Trivy gate in `docker-publish.yml`, and the `docker` ecosystem in Dependabot |

## Former `domainRouter` and `rpcRouter`

The files the review saw were stale, untracked copies. `domainRouter` was split into per-domain routers in 434939f3, and the generic `/api/rpc/:name` router was replaced by `POST /api/enrollment-history/:operation` in 1958a3e0. Both are gone from the tree. The routers that replaced `domainRouter` are mounted and already have the checks the review asked for:

- `GET /api/occurrences` checks `teaching.occurrences.list` for every id in `session_ids` (`occurrenceRouter.ts`).
- `PUT /api/copy-templates/...` calls `authorizeCopyTemplateScope` (`copyTemplateRouter.ts`).
- `POST /api/teachers/bulk-delete` runs the single-delete `authorizeResource` check for each teacher before the delete (`teacherRouter.ts`). The delete itself still uses the service role, as a single delete does; it only runs once every id has passed the check.
