# EduLog 2.0 prerelease tracking

The first alpha releases the currently available features. It does not deploy production or promise a date for the stable release. Each completed batch gets a new alpha number and an updated changelog; published tags and versioned images must not be overwritten.

| Item | Current state | Completion condition |
| --- | --- | --- |
| School history create/update | Fixed in alpha.1 | Writable-only payloads; blank dates persist as null; unrelated patches preserve dates; regression tests pass. |
| OAuth callbacks | Available since alpha.12 | Built-in and custom OAuth/OIDC sign-in providers go through the API's callback bridge (`/api/auth/bridge/callback`). Administrators manage them in System settings → Login providers (migrations `1000180`, `1000181`, `1000189`; see [auth-oauth-mail.md](auth-oauth-mail.md)). |
| Storage proxy | Deferred; no current frontend Storage calls | Agree on the upload/download workflow, implement permission-checked server-issued signed URLs, and verify authorization before exposing the feature. |
| Remaining intended 2.0 features | Listed in [`stable-2.0-scope.md`](stable-2.0-scope.md); decisions recorded 2026-12-20 (AI on by default, OIDC apps opt-in, Chrome Web Store listing in 2.0, next release alpha.14); features and checks still open | Confirm the final feature list with the maintainer; record each item's acceptance criteria in the scope document. Target alphas are not assigned per item: the next release is alpha.14, and an item ships in the first alpha in which it is done and verified. |
| Database upgrade | Required for evaluation installs | Back up first. The `db-migrate` service upgrades a v2.0.0-alpha.12 or later database when EduLog starts. Older databases first need the v2.0.0-alpha.12 chain. CI checks backup → restore → upgrade with seeded data. |
| Automatic migrations | Done | The chain is consolidated into the `2000001`–`2000005` baseline. `db-migrate` applies pending files and checks the schema against `schema-manifest.txt` before the API starts. CI checks that a fresh baseline and an upgraded alpha.12 database have the same schema (see [supabase/migrations/README.md](../../supabase/migrations/README.md)). |

Storage is a known deferred capability, not an automatic requirement for stable 2.0. Their inclusion must be decided when the final feature list is confirmed.

## Stable promotion criteria

- The agreed final feature list is complete or explicitly deferred out of 2.0.
- No release-blocking known bugs remain.
- Frontend/API tests and builds, migration/RLS/security gates, and image health checks pass for the exact release commit.
- Login, roster/report workflows, collaboration recovery, and authorization are verified in an evaluation deployment.
- Database upgrade and backup restoration are verified with representative existing data.
- Publish a new `v2.0.0` tag and non-prerelease Release, with matching frontend/API images; only stable releases update stable aliases.
