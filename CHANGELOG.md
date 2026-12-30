# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Security
- The optional nginx TLS overlay, with the default Envoy gateway, let anyone reach Studio’s internal API (including its SQL endpoint) without a login, using a path such as `/sso/..\api/…`. Forwarded paths containing a backslash, an encoded slash or an encoded dot are now refused. If you use `supabase/docker-compose.nginx.yml`, update the config, recreate the `nginx` container and check its access log for such requests.
- The Caddy and nginx overlays no longer forward `/sso/*`, which Envoy passed to Studio without a login.

### Fixed
- Opening a student’s report page no longer rewrites existing lessons. It used to set cancelled or changed lessons back to scheduled. Lessons already overwritten are not restored; `supabase/utils/find-overwritten-occurrences.sql` lists the ones on holidays.
- Teachers can create a report again. The database refused it with a permission error for everyone except administrators, even with the right to create reports in that class (migration `2000016`). Who can see or create which report does not change.

### Changed
- The report, quick edit, class and student pages load faster, most of all for teachers with roles in some classes only. Migration `2000014` replaces the slow access checks without changing who can see what; back up the database before upgrading.
- Reading classes and classrooms no longer checks every class in the system, so lists that show a class name, such as the report list that reloads after a save, open faster for teachers with roles in some classes only (migration `2000015`). Creating a report is faster for them too when the class has a holiday or suspension. Accounts with a role exclusion gain less, because each of their classes is still checked on its own.
- The report page shows its list first and adds missing lessons in the background. If the date a link asks for has no lesson yet, the editor waits until it is created.
- The Caddy and nginx overlays answer `/rest`, `/graphql`, `/realtime`, `/mcp` and `/sso` on `PROXY_DOMAIN` with 404, so application data is reachable only through EduLog’s own API. If you called one of these routes directly, move to the EduLog API. Studio’s Realtime inspector no longer works through the public domain. Sign-in (`/auth/v1/*`) and Studio’s file manager (`/storage/v1/*`) are still forwarded.

## [2.0.0-alpha.16] - 2026-12-26

### Changed
- Pages below a top-level page show their place in the site (for example 學生列表 › 王小明 › 報告總覽) in a bar that stays on screen, replacing each page’s own back and 返回儀表板 buttons. A 上一頁 button appears beside it when there is a previous page in the app. On a narrow screen the trail shows the parent and current page, with … for the rest.
- Teacher assignments in the class editor are one summary line each, opened one at a time. Removed rows stay, with undo, until the class is saved. The classroom role list uses the same layout.
- The workspace read settings are one row per setting, with an either-or date range; the source-tab picker shows only with several tabs open.
- The extension shows its own icon where a placeholder "E" was.
- Extension sync: a source lesson the report does not have now replaces that course’s primary lesson instead of keeping the old one as a secondary entry. Another course’s lesson on the same report is never replaced. A lesson already recorded as a secondary entry still swaps places with the primary. The confirm step lists the completion and progress that will be cleared.

### Added
- The confirm step can combine both sides of 學習報告, 聯絡欄 and 課堂筆記/紀錄 in an editable box. A later sync keeps EduLog text that already holds the source value.
- Sync check: after a sync, or with 只核對，不寫入, EduLog is compared with the source and each short field is listed with its reason.
- The source staff-only field (課堂紀錄填寫異常) is synced to class notes.

### Fixed
- Opening the report reference panel could fail with a database timeout once there were many reports. It now finds the lesson’s reports before checking access (migration `2000013`).
- Courses, classrooms and classes created before teaching workspaces were removed could keep the old id, which left reports with no lessons to choose and refused their saves (422). Migration `2000012` moves them to the current id.
- When a report’s enrollment can no longer take lesson progress (withdrawn, or an inconsistent course record), the editor says so instead of showing a locked, empty lesson list. The 課次 list’s placeholder no longer reads 請選擇課程.
- Opening a report or student from a class list no longer reloads the whole app.
- A report save refused for its lesson entries now says why (withdrawn or mismatched enrollment, lesson of another course, or a lesson recorded twice); the server log records which database rule refused any other write.
- Editing a teacher assignment no longer reorders the list, drops focus or moves the row to history while typing. Rows without a teacher are now reported instead of being silently discarded on save.
- Extension sync: a blank part of the source class note keeps EduLog’s, combining keeps both staff notes, a combined text is no longer replaced by the source when EduLog changes first, the sync check no longer reports rows that were never meant to be written or passes unreadable ones, and reading again keeps your choices.
- Teacher assignments: making two saved rows identical is now blocked instead of losing one of them.
- The source internal record (learning status and notes) was not written to 課堂筆記/紀錄.

### Deployment
- `db-migrate` applies `2000011_extension_lesson_replace.sql`, `2000012_normalize_legacy_teaching_scope.sql` and `2000013_reference_report_page.sql` at start-up. Secondary entries that earlier syncs created stay; remove them in EduLog if they are wrong.

## [2.0.0-alpha.15] - 2026-12-25

### Changed
- Extension sync treats the source site as the truth: a non-empty source value replaces the EduLog one, including attendance a teacher entered (present, absent or not yet taken), report content and the lesson. An empty source value keeps the EduLog one. The confirm step shows each difference as a choice between the EduLog value and the source value, with the source preselected, and offers one button to take all of either side.
- The source lesson becomes the primary lesson of the report. A lesson already recorded as a secondary entry swaps places with the primary one; no entry is removed.
- Reports of classes that are not in EduLog are kept as history without asking.
- Apply the minor and patch updates of the web app and server dependencies.
- Every place in the extension that asks which value to keep (confirm step, automatic attendance and makeup changes, the difference screen, report history conflicts) uses the same two-or-more option cards, with EduLog first and the source second. Automatic changes can be applied or left all at once.

### Fixed
- Stop the database crashing under traffic: PostgREST's pre-request guard could not be executed by `anon`, and on `supabase/postgres:15.14.1.112` a reused prepared statement then crashed the backend with SIGSEGV about every 30 seconds. Migration `2000009` grants `anon` the guard only.
- Write present attendance to EduLog: the API rejected the whole batch when it contained a present change.
- Read every report linked from the class page, so its content is imported instead of only the link.

### Deployment
- Upgrade from alpha.14 as soon as possible. `db-migrate` applies `2000009_anon_pre_request_guard.sql` at start-up; no manual step is needed, and it is safe if you already ran its `GRANT` statements by hand.
- Migration `2000010` also applies at start-up. Reload the extension and recheck its connection after upgrading.

## [2.0.0-alpha.14] - 2026-12-21

### Added
- Add a light, dark or auto (follow the device) theme switch: three choices in Settings and the sidebar, and one button in the site header and on the sign-in page. The choice beats the system setting, is applied before the first paint, is kept with the display preferences only after you allow functional storage (otherwise for the current visit), and other tabs follow it.
- Give the browser extension a light, dark or auto colour theme.
- Show when each class was last synced, from EduLog instead of this browser: the workspace class list asks the server (`POST /api/extension/v1/class-sync-status`, a function in the baseline) for the last completed import of each listed class, including imports run by other teachers who can read the same classroom. Only the time and whether you ran it are returned, never who else did; older servers fall back to this browser's own records.

### Added
- Guide administrators when AI assist has no provider or no quota: the AI panel explains what is missing and who can set it up, instead of showing buttons that fail. The AI bootstrap response now says whether the user can manage AI and whether a quota is configured.
- Add extension icons (16, 32, 48 and 128 px), store screenshots and the stable 2.0 Chrome Web Store listing text; see `docs/deployment/extension-store-listing.md`.

### Changed
- Fold the class sync status, makeup history and attendance sync migrations (`2000006`–`2000008`) into the `2000001`–`2000005` baseline. **A database at v2.0.0-alpha.12 or older can no longer be upgraded automatically**: `db-migrate` refuses it without changing it. Move its data into a fresh install (`pg_dump --data-only`, then restore), or stay on the v2.0.0-alpha.12 chain; databases older than alpha.12 must first apply that chain. A database that already tracked the old `2000001`, `2000003` or `2000004` files will report a changed checksum for them. See `supabase/migrations/README.md`, "Upgrading".
- Finish dark mode on every EduLog screen: the report editor and report panels, classroom and session pages, calendar, enrollment and transfer dialogs, settings, student and teacher pages now use the theme colours, with status colours (success, warning, info, danger) that keep their contrast in both themes. Status pills share one badge component. Tinted shadows that glowed under buttons are gone. The teaching-site pages the extension enhances keep their own light styling on purpose.
- Guard dark mode: a test fails when a screen uses a raw colour class such as `bg-white` or `text-gray-700`, and the accessibility gate now opens the dialogs in dark and counts large boxes still painted light, which contrast checks cannot see.
- Keep the workspace class list and the source-tab choices current: they follow browser tabs opening, closing and changing, and the sync times refresh when the workspace regains focus, after an import completes and every minute while it is visible.

### Fixed
- Fail closed when Presidio stalls or returns an unreadable body: AI requests now get `503 AI_DEIDENTIFICATION_UNAVAILABLE` and nothing is sent to the AI provider, instead of hanging or sending text that was not de-identified.
- Set 待點名 students to 出席 when the source class marks them present: the class report grid's attendance icon is now read, so attendance no longer depends on each report having been read; a day with an unmapped source student still updates attendance and only skips inferred absences.
- Add students from another class as 補課 on every sync: the chosen enrollment (a regular enrollment of the same course in another class) decides it, so remembered or manually chosen mappings no longer skip the makeup. Attendance is checked again after makeups and bindings, so a makeup student who was present is set to 出席.
- Apply makeups and attendance from 確認並同步 even when there is nothing new to import.
- Write the other report fields when one cannot be mapped: an unmatched lesson (with its completion and section progress), an unrecognized learning status or a field the list and editor pages disagree on now waits on its own, and the result screen names it. A student identity conflict still holds the whole report.
- Run the workspace's automatic makeup and absence decisions: the extension kept only a fixed list of server capabilities, so `makeup_reports` and `attendance_autosync` never reached the workspace and no student was added as 補課 or marked 不出席. Every capability the server reports is now passed through.
- Write source report contents into EduLog fields that are blank: a field that is empty in EduLog (or attendance that is 待點名 or the system's automatic absence) takes the source value without a review. A field that differs no longer holds back the whole report; only that field waits for a decision, and the result screen names it.
- Fill blank EduLog fields on a re-sync even when the teacher edited other fields, and never overwrite a field an earlier sync left out because it differed.
- Set 出席 from the source: automatic attendance moves a student the source marks present from 待點名 (or the system's automatic absence) to 出席 (migration `2000008`). A teacher's own attendance is never changed.
- Show what the sync did on the result screen: makeup and attendance counts, and every note about makeups, attendance or partly written reports.
- Open the correct report from the extension side panel: when a date matches several occurrences of an enrollment, the one that already has a report is selected, so the "Create New Report?" prompt no longer appears for an empty bookable slot.
- Open the lesson the source form is about when a student has two lessons on one day: the side panel is told the synced report, the mapped class and the class's start time, and picks that lesson instead of the morning one. In the source dialog, 直接回填 is offered only for that lesson's report, and a report from the other lesson asks for confirmation.
- Fill the source "learning course" automatically: the source `Lesson N` option is matched to the EduLog lesson with sequence N instead of by name.
- Stop asking to confirm 課程／教材 for every `Lesson N` during sync: the report editor's lesson choice is read as lesson N of the confirmed course, so no per-lesson rule is needed.
- Load remembered field mappings again: lesson and progress fields were sent with signatures the server rejects (`VALIDATION_FAILED`), which failed the whole batch, so attendance and other remembered rules were not applied and reports stayed as unbound history.
- Show why a report's field-mapping read failed: the card now has a 「診斷」 section with the error code, the rejected fields and the request ID.
- Run the roster's makeup decisions for students who are already known in EduLog but have no source student ID. When the student has several enrollments in other classes, the latest is preselected for the teacher to confirm.
- Bind the source report of a makeup student into the makeup report of this class's lesson, instead of keeping it as enrollment history (migration `2000007`).
- Make the Realtime container healthy: its health check passed the `Authorization` header with literal backslash-quotes, so curl received a broken header and Realtime answered 403 forever, which stopped the whole stack from starting.
- Let `db-migrate` upgrade existing databases: it now connects as `supabase_admin` (setting `EDULOG_MIGRATE_USER`), the role that owns their objects. As `postgres` it failed with "must be owner of function".
- Name the owner and the role to use when migrations cannot alter the objects, and explain what to do when a database is behind the v2.0.0-alpha.12 schema, instead of a bare psql error.

### Security
- Update the server's `helmet` (9) and `undici` (8) and the minor and patch updates of the web app, server and tooling; ignore TypeScript major releases in `/server` until the tooling supports them. No open Dependabot or code scanning alerts.

### Deployment
- Back up first. **A database at v2.0.0-alpha.12 or older cannot be upgraded automatically**: the migrations were consolidated into the `2000001`–`2000005` baseline and `db-migrate` refuses a database that has EduLog tables but no migration tracking. Follow "Upgrading" in `supabase/migrations/README.md`; a new database is unaffected.
- `db-migrate` connects as `supabase_admin` (`EDULOG_MIGRATE_USER`); check that override if you set one.
- Reload the extension and recheck its connection after upgrading.

## [2.0.0-alpha.13] - 2026-12-12

### Added
- Sync the class roster and attendance from the source site by default, including students missing on either side, with every automatic decision shown for review before anything is written.
- Add an in-app notification area that screen readers announce, that shows inside open dialogs and that pauses on hover and focus.
- Follow the system light or dark setting across the whole app from the first paint.

### Changed
- Build every dialog, the report, AI and de-identification side panels, the phone menu and the language picker on the native dialog, with focus kept inside and returned afterwards.
- Open select, dropdown and date menus in the top layer; ask with in-app dialogs instead of the browser's confirm and prompt boxes.
- Move all colours to brand tokens; raise text contrast to WCAG AA in light and dark; show field borders and a focus ring on every focusable element.
- Show timestamps in the user's language and preferred time zone, and move the remaining hardcoded text into the translations.

### Fixed
- Create a brand-new student's source enrollment and reports in the same sync.
- Fix sign-in provider administration errors, MFA rules for passkeys and recovery codes, and the extension sync diff.
- Stop the Presidio container deadlocking at start-up.

### Security
- Replace the unmaintained `vue-toastification` release candidate and pin the web app base images by digest.

### Deployment
- Back up first. The new `db-migrate` service applies the consolidated `2000001`–`2000005` baseline on every start and upgrades an alpha.12 database; older databases first need the alpha.12 migrations.
- Reload the extension and recheck its connection after upgrading.


## [2.0.0-alpha.12] - 2026-12-10

### Added
- Add guided tutorials with a practice sandbox: 12 lessons, shown by page permission, that run against in-browser demo data and save progress on the server.
- Sync source-site reports into EduLog: previous admissions become classless source enrollments, and reports without a matching session appear as unscheduled reports in the student report list.
- Add "take all from source" and "keep all EduLog" decisions to the extension diff review.
- Redesign the landing page and add privacy, terms and accessibility pages, cookie consent, a real 404 page and SEO metadata.
- Add a dedicated sign-in methods card with QR-code authenticator enrollment, passkey capability detection and a single auto-submitting MFA code field.

### Changed
- Simplify the extension popup to one URL field for pairing, with shorter pairing and settings copy. The browser connection name can be renamed in EduLog afterwards.

### Fixed
- Load the Homework Check comparison group from every readable student instead of a capped student list.
- Stop student credential and contact updates from failing with `UNKNOWN_FIELD`.
- Remove unfinished authenticator enrollments and accept empty GoTrue OAuth client lists.

### Security
- Update `ws` and `vue-i18n` past newly reported high-severity advisories.

### Deployment
- Apply migrations through 1000188 before deploying the matching API, frontend and extension.
- Set `EDULOG_WEB_BASE_URL` and the operator and legal settings for the public pages, and review the legal templates before going live.

## [2.0.0-alpha.11] - 2026-11-19

### Added
- Discover configured GoTrue sign-in methods and manage custom OAuth/OIDC providers as disabled drafts.
- Add email OTP and magic links, SMS, SAML, passkeys, MFA and recovery codes through EduLog cookie sessions.
- Add opt-in external OIDC applications with user consent, grant revocation and data access restrictions.

### Fixed
- Require MFA on Realtime connections and preserve AAL2 sessions when changing email or password.
- Align MFA enrollment availability with verification settings and persist validated discovery URLs.

### Security
- Expire browser sessions after 8 idle hours or 30 days and require a six-digit confirmation code for extension pairing.
- Harden rate limiting, content security policy, external links and database permissions.
- Bind the pooler to loopback by default, update the Presidio image and add automated security scans.

### Documentation
- Add the November 2026 UI/UX and accessibility review.

### Deployment
- Apply migrations through 1000183 before deploying the matching API, frontend and extension. Restart any pending pairing requests created before the upgrade.
- Configure provider egress restrictions, callback URLs and delivery credentials as documented.
- The release owner waived staging acceptance. Real provider and full-stack Storage/Realtime verification remain pending. See the release deployment notes.


## [2.0.0-alpha.10] - 2026-11-16

### Fixed
- Fix cross-course progress reads and restore saving on older reports.
- Keep report and occurrence IDs paired when switching lessons, and show complete visible student history.
- Copy all selected lesson progress entries in primary-first order and restore the Quick Edit and Homework Check cursors.
- Keep the native Remaining Lessons pagination visible in the extension theme.
- Serve the frontend entry and service worker without caching so browsers can pick up fixes.

### Deployment
- Apply migration 1000179 before updating the API and frontend. Purge stale frontend entry and service worker cache entries.

## [2.0.0-alpha.9] - 2026-11-16

### Added
- Support Authentik sign-in and existing-account linking through GoTrue custom OIDC.

### Fixed
- Restore classroom and class creation for authorized teaching owners.
- Show the teachers assigned on each occurrence date and preserve attendance across retries, schedule changes, leave and closures.
- Preserve multi-lesson progress when saving reports and allow eligible trial reports to be added by hand.
- Use the primary course and lesson for report reference and course copy. Preserve end-only progress.
- Restore attendance copy and personal templates, using the selected occurrence time and roster.
- Restore cross-class makeup report creation for teachers with source enrollment and target class access.
- Translate classroom and account security messages and preserve native password autofill.

### Deployment
- Apply pending migrations through 1000178 and deploy the matching frontend, API and Presidio images.

## [2.0.0-alpha.8] - 2026-11-13

### Fixed
- Restore class workspace access for assigned teachers and assistants, including lesson and leave reads.
- Fix JSONB progress queries and reduce database work for report completion and provisioning.
- Keep the class roster usable when an auxiliary request fails.

### Added
- Show and manage configured OAuth identities from account security.
- Verify class workspace access against PostgreSQL and PostgREST before publishing images.

### Deployment
- Apply migrations through 1000173 before deploying the matching frontend and API images. See the OAuth deployment guide before enabling manual identity linking.

## [2.0.0-alpha.7] - 2026-11-13

### Added
- A single report can record completed makeup progress and new lesson progress across multiple courses. Attendance and comments remain shared.

### Changed
- OAuth now uses the EduLog API bridge so Supabase Gateway can remain private. Password and refresh-token exchanges use per-request GoTrue clients.
- Company history synchronization targets a confirmed lesson entry and preserves other progress.

### Fixed
- Class occurrence authorization applies the requested session scope, fixing calendar 403 responses for classroom-scoped teachers.
- Reports can be atomically corrected to the occurrence where teaching happened while preserving report identity and history.
- The About page links to EduLog GitHub Packages and image instructions.
- Transactional email subjects and templates have been refreshed, with sender display-name configuration.

### Security
- Upgrade the API IP address parser and cover additional reserved IPv6 ranges.
- Patch API HTTP client security advisories.

### Tests
- Add regression coverage for scoped occurrence authorization, isolated authentication sessions, private Supabase OAuth callback handling, multi-course reports, occurrence correction, and extension history synchronization.
- Run Docker image health and boundary smoke checks in CI.

### Deployment Notes
- Publish matching frontend, API, and Presidio images tagged 2.0.0-alpha.7. Alpha images do not update stable aliases.
- Back up the database, then apply all unapplied migrations in filename order through 1000171_extension_primary_lesson_sync.sql.
- Migration 1000169 backfills legacy single-lesson reports into lesson entries. Keep a database backup; code that predates multi-lesson reports may not display secondary lesson progress.
- This release does not deploy or migrate the existing production environment.
- No pre-production environment was available. Verify OAuth provider round-trips, live refresh-token behavior, and configured email delivery before production deployment. Sender-domain SPF, DKIM and DMARC alignment and SMTP reputation affect delivery.

### Release Notes
- See .github/releases/v2.0.0-alpha.7.md for highlights, migration details, and verification evidence.

## [2.0.0-alpha.6] - 2026-11-10

### Added
- A commented-out Keycloak sign-in option for the Auth service (`KEYCLOAK_*` in `.env.example`).
- The Presidio analyzer is published as `ghcr.io/kenny1203520/edulog-presidio`, with the spaCy pipelines of 24 languages built in. `EDULOG_PRESIDIO_LANGUAGES` now picks the languages loaded at start, so changing them needs only a restart, not a rebuild; an unknown code stops the container.
- Prerelease images also get a channel tag (`alpha`, `beta`, `rc`) that follows the newest release of that channel. `latest` still moves only with stable releases.
- `docker-compose.build.yml` builds the frontend, API and Presidio images from source.
- De-identification supports all 24 languages the Presidio image ships: ca, da, de, el, en, es, fi, fr, hr, it, ja, ko, lt, mk, nb, nl, pl, pt, ro, ru, sl, sv, uk and zh. Migration `1000160_presidio_languages.sql` widens the database checks. Settings show languages that are not loaded and the command that restarts Presidio with them, instead of a rebuild command.
- System role names, audit actions and resources, and account/RBAC domain errors have English and Traditional Chinese labels. The account approval screen also labels role groups by domain and moves focus to the rejection reason.
- EduLog source code and documentation now include Apache-2.0 licensing and third-party notices. Release extension archives and runtime images carry `LICENSE` and `NOTICE`.

### Changed
- `EDULOG_IMAGE_TAG` sets the tag of all three EduLog images and defaults to `alpha` until the first stable release. `EDULOG_API_IMAGE` is removed: deployments that set it should set `EDULOG_IMAGE_TAG` instead. The base Compose file now pulls the API image instead of building `./server`.
- The Presidio image is built on a pinned `presidio-analyzer` 2.2.362 base (tag and digest) instead of `latest`.
- Self-hosted Supabase services follow the upstream `self-hosted/v0.8.4` release (2026-11-05): Studio, Auth, PostgREST, Realtime, Storage, imgproxy v4, postgres-meta and Supavisor. Postgres stays on 15; `supabase/docker-compose.pg17.yml` and the EduLog-adapted `supabase/utils/upgrade-pg17.sh` move a database to 17. See `docs/deployment/supabase-upgrade.md`.
- Envoy replaces Kong as the default API gateway. The service is now `api-gw`, and the `kong` network alias keeps `http://kong:8000` working. Kong remains available through `supabase/docker-compose.kong.yml`.
- Logflare and Vector are no longer part of the default stack; `supabase/docker-compose.logs.yml` adds them back.
- `API_EXTERNAL_URL` now ends in `/auth/v1` and is also the token issuer. Deployments that set `SUPABASE_JWT_ISSUER` must update it to match.
- `PGRST_DB_SCHEMAS` defaults to `public,graphql_public`, so the `storage` schema is no longer exposed over REST.
- The base Compose file puts the API container on the `net` network, so it can reach the gateway without the production override.
- Teaching role grants, role inheritance and permission edits now obey the caller's own permission ceiling. Protected owner roles can only be assigned or removed by an owner.
- Pending accounts receive no permissions; accounts leaving the active state lose their extension tokens. Approver notices, last-owner guards, teacher account links and student profile enrollments now follow their intended authorization scope.
- Public-schema privileges are restricted for `anon` and `authenticated`; newly created public functions and tables do not regain the revoked grants by default. Extension release archives and all three runtime images include the license documents.

### Fixed
- The commented-out Google, GitHub and Azure sign-in examples in `docker-compose.yml` now use `${API_EXTERNAL_URL}/callback`. Since `API_EXTERNAL_URL` ends in `/auth/v1`, the old `/auth/v1/callback` suffix produced `/auth/v1/auth/v1/callback`.
- The nginx TLS overlay is attached to the `net` and `frontend` networks, so it can reach the gateway and the frontend.

### Security
- The API gateway blocks Realtime's `/api/tenants` and `/api/openapi` routes.
- The upstream Realtime and Storage releases include fixes for forged broadcast messages, a tenant ID issue, and signed upload URLs that bypassed row-level security.
- Eight confirmed authorization findings were addressed across the API and database, including privilege escalation through role grants, access by inactive accounts, and exposure of cross-scope student data.

### Deployment Notes
- Publish matching frontend and API images tagged `2.0.0-alpha.6`; alpha images do not update stable aliases.
- Back up the database, then apply every unapplied migration in filename order through `1000168_web_extension_policy_initplan.sql` (alpha.5 ended at `1000159_teacher_archive.sql`).
- Migrations `1000164`–`1000168` include authorization and database privilege changes. `1000164` removes inheritance rows that point to protected roles, and `1000165` revokes extension tokens for accounts that are not active; these changes cannot be reversed by rolling back the application image. Restore a backup to undo them.
- If migration `1000167` cannot drop `pg_graphql` because of privileges or dependent objects, run `DROP EXTENSION pg_graphql;` as `supabase_admin` as directed by the migration warning.
- `EDULOG_IMAGE_TAG` now defaults to `alpha` until the first stable release. Deployments that previously set `EDULOG_API_IMAGE` should set `EDULOG_IMAGE_TAG` instead.
- This release does not deploy or migrate the existing production environment.

### Release Notes
- See `.github/releases/v2.0.0-alpha.6.md` for highlights, security changes, migration details and verification evidence.

## [2.0.0-alpha.5] - 2026-11-09

### Added
- Teaching managers can create, rename and delete custom teaching roles, and the system settings tab shows only the sections each person can use.
- Teacher management is a searchable list with a detail pane: contact and account details, class and role assignments, archive and restore.

### Changed
- Teachers whose teaching role is granted only for a classroom or a class session can open that scope's pages and save its reports.
- Role policy settings (report notifications, today's schedule) save through `/api/roles/:id/permissions`.
- When an AI provider's model list cannot be loaded, the settings show the reason (invalid key, wrong address, timeout and similar) and a manual-entry hint.
- Environment variables are read and validated once per layer; names are unchanged. See `docs/deployment/environment.md`.

### Removed
- The unused Supabase edge functions and their gateway routes. Four of them let any signed-in user read data outside their own scope.
- Unused API routes, including `/api/rpc` and `GET`/`PATCH /api/permissions/:permissionId/policies`, and the frontend's legacy API mode (`VITE_API_V1_MODE`, `VITE_LEGACY_API_BASE_URL`).
- The archived teaching-workspace model and unused legacy database functions, views and the `documents` table.

### Security
- Patched dependency vulnerabilities in the API and frontend tooling, including `proxy-addr`, `body-parser`, `zod`, `qs`, `tinypool` and `vitest`.
- Release builds no longer restore a dependency cache, and release tooling no longer takes output paths from command-line input.
- Password fields are announced by their visible labels, and the sign-in email field supports password-manager autofill.

### Deployment Notes
- Publish matching frontend and API images tagged `2.0.0-alpha.5`; alpha images do not update stable aliases.
- Back up the database, then apply all unapplied migrations in filename order through `1000159_teacher_archive.sql`. `1000156` and `1000157` drop objects and cannot be reversed; restore the backup to go back.
- Remove the edge-function service settings (`FUNCTIONS_VERIFY_JWT`, `EDULOG_FUNCTIONS_ENVIRONMENT`) and any proxy routes to `/functions/v1` or `/api/v1`.
- A production API now stops at startup when `EDULOG_ALLOWED_ORIGINS` (`API_ALLOWED_ORIGINS`) is empty. No production deployment is included.

## [2.0.0-alpha.4] - 2026-10-23

### Fixed
- Fixed Vue template type errors in student enrollment, suspension editing and session details that blocked prerelease builds.

### Deployment Notes
- Publish matching frontend and API images tagged `2.0.0-alpha.4`; alpha images do not update stable aliases.
- Back up the database, then apply all unapplied migrations in filename order through `1000155_enrollment_transfer_log.sql`.


## [2.0.0-alpha.3] - 2026-10-23

### Added
- Added the AI report assistant with personal provider credentials, model selection, de-identification rules, generation history, and adoption tracking.
- Added the browser-extension side-panel report editor and direct form filling, with interface translations that follow the teaching site.
- Added class timelines, a paged class calendar, and clearer transfer-history feedback.

### Changed
- Report editing keeps local drafts safe through network loss, retries unsent changes, and resolves conflicts using editable fields only.
- AI generation can continue after disconnects and recover structured drafts from more provider response formats.
- Realtime side-panel connections use one-time tickets, while cached reads remain available as the ticket is issued.

### Fixed
- Fixed report and classroom loading, AI assistant panel visibility, OpenRouter sign-in return handling, and extension side-panel form checks.

### Deployment Notes
- Publish matching frontend and API images tagged `2.0.0-alpha.3`; alpha images do not update stable aliases.
- Back up the database, then apply all unapplied migrations in filename order through `1000155_enrollment_transfer_log.sql`.
- Configure `API_EXTENSION_ALLOWED_ORIGINS` and `EDULOG_WEB_BASE_URL` before using the extension integration. No production deployment is included.
- Release notes are generated from GitHub pull requests and commits when the `v2.0.0-alpha.3` tag is published.

## [2.0.0-alpha.2] - 2026-10-17

### Added
- Added the browser-extension integration: PKCE pairing with revocable extension-scoped credentials, a workspace API for catalog and field mappings, and history report import with preview, reconciliation and lifecycle receipts.
- Rebuilt the extension provider view with a weekly to-do, class roster cards, lesson report cards, quick attendance tiles and a copyable attendance summary.
- Added date-effective class transfers recorded in a class history, and cancellation of single-lesson transfers from the class page and transfer history.
- Added per-classroom and per-class today's-schedule visibility for teaching roles: all classes, assigned classes only, or hidden, set beside report notifications under Role settings.
- Added a Playwright test runner and workflow scaffold.

### Changed
- Single-lesson transfers are authorized by RBAC (`teaching.enrollments.update` in both classes) in addition to teacher assignment.
- Report placeholders follow the enrollment start date, and back-dated lessons are filled in before placeholders are synced.
- Today's schedule is decided by teaching roles only; `system.dashboard.schedule.all` is removed.
- Student creation and sensitive-data access follow platform and scoped permissions; blank student emails are normalized.
- Reorganized the API source into config, http, infra, auth, domain, routes (rest, pages, extension), realtime and openapi folders.

### Fixed
- Fixed iOS Safari zooming in on focused inputs and staying zoomed; pinch zoom still works. The font-size steppers no longer zoom on double tap.
- Fixed the class page's live-status popover being clipped by the sidebar.
- Fixed single-lesson transfer rejections being shown without a reason, and v1 report occurrences not being read.
- Fixed ownerless enrollments skipping the single-lesson transfer and repair authorization checks.
- Fixed the release image check starting the API without the required `EDULOG_WEB_BASE_URL`.

### Tests
- Added integration fixtures for transfer cancellation, class history, report syncing, transfer RBAC and today's-schedule modes, plus unit coverage for the schedule editor and iOS viewport handling.

### Deployment Notes
- Publish matching frontend and API images tagged `2.0.0-alpha.2`; do not update stable image aliases for alpha releases.
- Back up an existing database and apply all unapplied migrations in filename order through `1000147_dashboard_schedule_scoped_visibility.sql`; follow `docs/deployment/rollout-1000142-1000146.md` for 1000142-1000146.
- After upgrading, system roles no longer widen today's schedule; assign a teaching role set to All classes where needed.
- The browser extension needs `API_EXTENSION_ALLOWED_ORIGINS` and `EDULOG_WEB_BASE_URL`; see `docs/deployment/web-extension.md`. No production deployment is included.
- See `.github/releases/v2.0.0-alpha.2.md` for prerequisites and limitations.

## [2.0.0-alpha.1] - 2026-10-04

### Added
- Introduced the Express authentication/API backend with same-origin cookie sessions and server-only Supabase credentials.
- Added system administration, audit logs, and scoped teaching role assignments with inheritance and exclusions.
- Added course progress gap hints and effective occurrence rosters, including makeup students.

### Changed
- Routed frontend data and collaboration through the API backend; production configuration uses API v1.
- Improved scoped enrollment visibility, page read models, and collaboration reconnection.
- Published the currently available 2.0 functionality as an alpha prerelease; subsequent functionality will arrive in numbered alpha releases.

### Fixed
- Fixed school history edits sending read-only IDs and timestamps, causing `UNKNOWN_FIELD` errors.
- Fixed school history creation with a blank end date and clearing existing dates by sending `null`; unspecified PATCH dates remain unchanged.
- Fixed the Nginx bootstrap emitting a literal `api_location` directive instead of the API proxy configuration, preventing frontend container startup.
- Fixed occurrence report roster consistency, committed report state, and upstream WebSocket teardown.

### Tests
- Added school history form, writable-payload, nullable-date, and strict API validation regression coverage.
- Kept frontend/API tests and builds and migration/RLS/security gates required before image publication.

### Deployment Notes
- Publish matching frontend and API images tagged `2.0.0-alpha.1`; do not update stable image aliases for alpha releases.
- No production deployment is included. OAuth callbacks and a Storage proxy remain unavailable.
- Back up an existing database and apply all unapplied migrations in filename order through `1000115_report_occurrence_authoritative_roster.sql` before using this version. An image downgrade does not reverse schema changes.
- See `.github/releases/v2.0.0-alpha.1.md` and `docs/deployment/alpha-roadmap.md` for prerequisites, limitations, and stable promotion criteria.

## [1.8.1] - 2026-09-05

### Fixed
- Fixed report placeholder provisioning failing with `42501` under scoped RLS, which previously caused class detail pages to show a course-load error.
- Added a key-based report INSERT policy that validates the effective occurrence roster and assigned teacher, including single-lesson transfers.
- Kept class workspace loading usable when optional placeholder provisioning is denied; existing reports remain available.

### Tests
- Added regression coverage for RLS-denied placeholder upserts, non-authorization failures, and the editor INSERT policy contract.

### Deployment Notes
- Apply `1000037_editor_security_hardening.sql`, `1000038_editor_rbac_boundary_hardening.sql`, and `1000039_editor_report_insert_rls_fix.sql` in staging, verify assigned and unassigned teacher access, then deploy to production.
- Rebuild and redeploy the frontend with package version `1.8.1`.

## [1.8.0] - 2026-08-16

### Added
- Added a central error-feedback layer (`useFeedback`, a typed `AppError` hierarchy, and Supabase/domain error mappers) that resolves any thrown or returned error to a translated, persistent toast instead of raw English text, an untranslated domain code, or `[object Object]`.
- Added `datetimeFormats`/`numberFormats` to the i18n configuration and CLDR plural forms for count-based messages.
- Added a batched, narrow-column progress-summary query for session rosters, replacing one paginated full-row request per student with a single request for the whole roster.

### Changed
- Routed date/time display through the app's selected language instead of the browser's for the 13 places that previously formatted dates with no explicit locale, and rewrote autosave's relative-time labels with `Intl.RelativeTimeFormat`.
- Translated the remaining hardcoded strings across the report editor, save pipeline, and student detail views: icon-button tooltips, save-result and collaboration messages, and version/loading labels.
- Trimmed rich-text jsonb columns out of list-only report queries and the report save pre-fetch; the save pre-fetch now only pulls the full row when a conflict is actually detected.
- Batched several per-item request loops (teacher bulk delete, guest-enrollment lookups) into single queries, and removed a redundant session-teachers re-fetch that ran on every occurrence date navigation.

### Fixed
- Fixed several previously silent failures (transfer/enrollment schedule regeneration, a confirm-modal action, dashboard load, split-pane report search) to show an explanatory, actionable message instead of nothing or a misleading "no results" state.
- Fixed the `dashboard.schedule.time_zone` translation key being present in zh-TW but missing from en.
- Replaced the native `confirm()` prompt for PWA updates with the app's own confirmation dialog.
- Fixed the report editor showing an incorrect online participant count when multiple teachers shared a report.
- Fixed collaborative editor initialization races, stale refs, and Tiptap update timing that could hide inputs or throw runtime errors.
- Added bounded Yjs/Realtime payload validation, scoped report access, safe external links, and version-checked restore/conflict resolution.

### Tests
- Added regression coverage for the error mapping utilities, autosave retry behavior, the notifier's persistent-error-toast timeout, locale key parity between en and zh-TW, and the batched progress-summary query.
- Added coverage for collaboration participant counts, three-way conflict merge, private report access, bounded payloads, and safe external links.

### Deployment Notes
- Deploy migrations `1000037_editor_security_hardening.sql` and `1000038_editor_rbac_boundary_hardening.sql` before enabling private collaboration.
- Rebuild and redeploy the frontend with package version `1.8.0`.

## [1.7.5] - 2026-08-16

### Fixed
- Fixed the class report list rendering empty for enrollments with no single-lesson transfer history, even though the incomplete-reports banner correctly showed pending entries; `get_effective_single_lesson_transfer_targets` and `get_single_lesson_transfer_history` no longer require a transfer record to authorize an assigned teacher's read.
- Fixed assigned teachers being unable to view a student's historical reports on enrollments they did not personally create.
- Fixed the report list dropping reports whose class occurrence was missing from the merged schedule instead of showing them.
- Fixed autosave permanently stalling after a single failed save; new edits now correctly re-arm the retry queue.
- Fixed a Yjs collaboration broadcast being able to bypass optimistic-concurrency checks and silently overwrite another editor's saved content.
- Fixed every connected peer re-saving a remote collaborator's edit, multiplying writes and version conflicts for a single change.
- Fixed unsaved report content and collaborative snapshots being discarded on tab close, refresh, and report/occurrence switching.
- Fixed a stale collaborative snapshot being silently overwritten with older canonical content instead of being preserved for review.
- Fixed holiday closure/release syncing bumping report versions on reports already in the target state, needlessly invalidating open editors.

### Tests
- Added regression coverage for the report list surviving a forbidden transfer-target lookup, autosave retry after a failed save, and the relaxed read-authorization migration contract.

### Deployment Notes
- Apply `1000035_relax_transfer_read_authorization.sql` after the existing transfer migrations before deploying the frontend.
- Rebuild and redeploy the frontend with package version `1.7.5`.

## [1.7.4] - 2026-08-08

### Added
- Added a complete single-lesson transfer history interface on student enrollment cards, including active and closed audit records.
- Added recovery for missing reports on currently effective transferred lesson occurrences, with a guarded “regenerate report” action.
- Added repeatable transfer support so reports can move through chained lesson changes and return to a previous class without losing content or audit history.

### Changed
- Quick attendance now shows each student’s current course and smoothly scrolls to and highlights the matching roster card on desktop and mobile.
- Clarified attendance colors across calendars and report lists: green for present, red for absent, amber for pending attendance, and gray for scheduled or neutral states.
- Improved single-lesson transfer source selection, custom-date handling, conflict merging, and report scheduling so later lessons return to the enrollment’s normal class.

### Fixed
- Fixed transfer history and effective-target RPCs that could fail with ambiguous or missing column references.
- Fixed missing transferred reports being omitted from the student report page after a report was deleted or never created.
- Added credential validation for entries containing any one of username, password, or link, plus contact-card copy, email, and phone actions.

### Tests
- Added regression coverage for transfer chains, report recovery and idempotency, transfer history display, attendance status colors, roster scrolling, and release metadata.

### Deployment Notes
- Apply `1000034_repair_effective_single_lesson_transfer_reports.sql` after the existing transfer migrations before deploying the frontend.
- Rebuild and redeploy the frontend with package version `1.7.4`.

## [1.7.3] - 2026-08-01

### Added
- Added single-lesson transfer report conflict management with per-field source/target selection, non-empty content priority, and safe cancellation when a conflict cannot be resolved.
- Added human-readable transfer conflict details for lesson, class, classroom, date, attendance, ratings, progress, rich text, and external links, with collapsible technical IDs for support diagnostics.

### Changed
- Reports now follow the effective students for each lesson occurrence, so students transferred out of a class no longer receive a report recreated in the source lesson.
- Existing reports move with a single-lesson transfer and retain their content; missing source reports are created only when entering the target lesson.

### Tests
- Added regression coverage for effective lesson rosters, report migration and rollback, idempotency, conflict resolution, readable formatting, and release metadata.

### Deployment Notes
- Apply `1000030_single_lesson_transfers.sql` and `1000031_single_lesson_transfer_conflict_resolution.sql` in order before deploying the frontend.
- No existing reports are automatically cleaned up by this release.
## [1.7.2] - 2026-08-01

### Fixed
- Made the DHI Nginx runtime execute EduLog's bootstrap script explicitly, generate the active Nginx configuration, and listen on the Docker-exposed HTTP and HTTPS ports instead of retaining the base image's port 8080 configuration.
- Assigned built frontend files to the non-root Nginx user so startup can safely regenerate runtime-config.js without elevating container privileges.

### Tests
- Added a Docker runtime contract covering the explicit entrypoint, non-root file ownership, active Nginx configuration generation, command handoff, exposed ports, and LF-only Alpine shell script.
- Verified the production image with live container requests: /healthz, /, /runtime-config.js, and the generated JavaScript asset all return HTTP 200, with runtime configuration marked no-store.

### Deployment Notes
- No database migration or Edge Function deployment is required for v1.7.2.
- Rebuild and redeploy the application Docker image so the corrected entrypoint and file ownership are included.

## [1.7.1] - 2026-08-01

### Fixed
- Enforced the scoped role policy for incomplete reports on both the dashboard and incomplete-report workspace: recipients must be linked to a teacher, assigned and explicitly present for the occurrence, and allowed by their effective class role; any explicit absence or deny takes precedence.
- Made the policy-aware report query fail closed instead of silently falling back to the broader attended-teacher scope.
- Required an effective `class_session_teachers` assignment on the occurrence date before applying the system, classroom, and class-session notification hierarchy; generic RBAC assignments no longer substitute for a class role, and classes with no eligible role or policy notify nobody.
- Prevented stale or shared authorization results by disabling client caching for `my_notifications`, returning personalized aggregate responses with `private, no-store`, and clearing incomplete-report views when the policy endpoint fails.
- Limited automatic occurrence-report creation to enrollments whose current status is `regular`.
- Added a database trigger that completes a regular enrollment only when a persisted report is present, fully completed, and references the course's highest-sequence lesson; chapter and progress-letter checks are no longer used.
- Kept enrollment completion as a one-way transition and prevented completed enrollments from producing a next-lesson report.
- Made classroom edit, visibility, and delete controls permanently visible and touch friendly.
- Fixed student profile breakpoints and overflow, historical-report calendar month synchronization, and class schedule wrapping at narrow widths.
- Changed the RBAC compatibility views to security-invoker mode, fixed the role trigger function search path, and removed duplicate legacy indexes.
- Added a release quality gate so tests, production type-checking, and the application build must pass before the container image can be published.

### Tests
- Added regression coverage for attendance plus effective-date role-policy eligibility (including yuan's 2026-07-25 assistant deny case), deny precedence, no-policy fail-closed behavior, authorization-sensitive no-store responses, regular-only report creation, final-lesson completion, responsive controls, calendar synchronization, and database linter remediations.

### Deployment Notes
- Apply `1000028_rbac_security_performance_and_enrollment_completion.sql` after `1000027`.
- Apply `1000029_strict_incomplete_report_notification_eligibility.sql` after `1000028`.
- Deploy the updated `aggregate-incomplete-reports` Edge Function after `1000029`, then deploy the frontend so `my_notifications` bypasses client caching.


## [1.7.0] - 2026-07-30

### Added
- Added extensible system roles and scoped RBAC policy foundations for system, classroom, and class-session assignments.
- Added three-level incomplete-report notification policies with inherit, allow, deny, effective-source display, and deny precedence across multiple roles.
- Added responsive room management with room details, notification policies, searchable child classes, inline class policy editing, and safe return to the full class editor.
- Added direct three-state quick attendance, visible-result batch operations, responsive student roster cards, and class-wide roster filtering.
- Added an accessible globe language menu shared by the landing, login, application sidebar, and settings pages.

### Changed
- Restricted user-facing incomplete reports and dashboard tasks to students from class occurrences where the current assigned teacher was explicitly marked present.
- Separated notification eligibility from report visibility; notification aggregation continues to use scoped role policies without granting access to other teachers' reports.
- Made class occurrence initialization select and navigate actual adjacent occurrences, ensure eligible reports idempotently, and distinguish load failures from genuinely empty schedules.
- Reworked class headers, room cards, student rosters, quick attendance, split views, and management panels for 375px through desktop layouts.
- Restored native same-tab behavior for internal links while preserving middle-click, modified-click, keyboard, and context-menu navigation; external sites remain safely opened in new tabs.
- Made room and class creation retries update already-created entities when a dependent teacher, policy, or occurrence synchronization step fails.

### Fixed
- Removed the incomplete-report scope checkbox and misleading access to all teachers' reports.
- Fixed initial class entry requiring manual previous/next navigation before occurrence and roster data appeared.
- Fixed quick-attendance content collapsing into unreadable columns at narrow widths.
- Fixed class title, room, schedule, time-zone, display-time-zone, and external-link wrapping and overflow.
- Fixed room card information hierarchy for class type, schedule rules, classroom, time zone, capacity, courses, and external links.

### Tests
- Added coverage for strict teacher-attendance report visibility, scoped policy inheritance and deny precedence, room/class policy workflows, safe partial-failure retries, language menu accessibility, responsive metadata, and native navigation contracts.

### Deployment Notes
- Apply `1000026_teacher_roles_and_incomplete_report_notifications.sql`.
- Apply `1000027_rbac_foundation_and_scoped_permissions.sql` after `1000026`.
- Deploy the updated `aggregate-incomplete-reports` Edge Function after the migrations.
- No additional v1.7.0 database migration is required.

## [1.6.0] - 2026-07-21

### Fixed
- Positioned rich-text placeholders inside the content body so formatting toolbars no longer cover them.
- Localized rich-text editor toolbars, style controls, link prompts, accessibility labels, and template editor badges in English and Traditional Chinese.
- Detected nested Yjs text changes so report notes immediately become dirty and enter the save queue.
- Serialized report auto-save requests so edits made during an in-flight save remain dirty and are persisted by the next request.
- Synchronized report editor parent state from the authoritative database row after each successful save.
- Prevented stale or unversioned Yjs snapshots from overriding newer report content.
- Filtered enrollment, trial activation, and transfer class options by course compatibility.
- Automatically synchronized enrollment classrooms from their selected class sessions.
- Made classroom selection optional during enrollment and filled it from the selected class.
- Replaced the classroom session filter with a searchable selector.

### Added
- Added weekly multi-day, monthly day-of-month, and exact-date camp schedules with per-day class times.
- Added draft camps with editable date ranges and atomic session schedule persistence.
- Added safe future-occurrence reconciliation that preserves classes containing reports, attendance, notes, or actual times.
- Added shared plain-text and collaborative editor contracts with reusable appearance presets.
- Added versioned TipTap JSON documents, Unicode-aware metrics, formatting controls, rich/plain/HTML accessors, and reusable read-only rendering.
- Persisted TipTap JSON and its canonical plain-text projection atomically for reports, templates, course descriptions, student notes, and teacher biographies.
- Added rich clipboard output, atomic template variables, report field metrics, editor settings persistence, and rich-text conflict/version previews.
- Added runtime auto-save and collaboration configuration, connection/presence status, and structured editor notification adapters.
- Added version-gated Yjs snapshot persistence and recovery for collaborative report drafts.
- Added local frontend and self-hosted Supabase environment templates.

### Tests
- Added regression coverage for queued saves, conflicts, errors, resets, and manual draining.
- Added regression coverage for recurring and camp schedules, occurrence reconciliation, enrollment session eligibility, and classroom synchronization.

### Deployment Notes
- Apply `1000022_report_collab_snapshot_versioning.sql` before deploying frontend code that uses versioned collaboration snapshots.
- Apply `1000023_rich_text_documents.sql` before deploying frontend code that reads or writes rich-text documents.
- Apply `1000024_recurring_and_camp_sessions.sql` before deploying frontend code that manages recurring or camp schedules.
- Apply `1000025_enrollment_classroom_consistency.sql` after `1000024` to backfill and synchronize enrollment classrooms and enforce course-compatible class selections.
- Legacy collaboration snapshots remain stored but are ignored until replaced from canonical report content.

## [1.5.2] - 2026-06-15

### Fixed
- Added classroom filtering to the student enrollment modal.
- Expanded student enrollment class session options to show weekday and time range.

### Deployment Notes
- No database migration required.

## [1.5.1] - 2026-06-15

### Added
- Added an external report overview URL field to the new student enrollment modal.

### Fixed
- Constrained the student enrollment modal height so its form content scrolls correctly on smaller devices.
- Corrected the PWA manifest app name to display as `EduLog`.

### Deployment Notes
- No database migration required.

## [1.5.0] - 2026-06-15

### Added
- Global incomplete report dashboard with filtering and attendance scoping.
- SessionDetailsView and supporting report services for classroom management.
- Holiday management view with tabbed closure and teacher leave tracking.
- AggregateService for API data aggregation and environment-based runtime configuration with Docker support.
- Automated report version snapshots.
- `robots.txt` file to allow web crawlers.

### Changed
- Updated docker-compose environment variables to use standard Supabase configuration keys.
- Ignored local ssl certificate directories in gitignore.

### Tests
- Added unit tests for HolidayCommandService and HolidayQueryService.

## [1.4.0] - 2026-06-14

### Added
- Student management module with student profiles, contact management, school history, and course enrollment workflows.
- Native HTTPS support for the EduLog frontend with externally mounted certificate and key files.
- External GitHub changelog link from the in-app changelog view.

### Changed
- Updated EduLog frontend proxy and security header deployment configuration for Caddy, Nginx, and HTTPS upstream scenarios.
- Expanded `.env.example` with frontend hostname, HTTPS, SSL, HSTS, and CSP deployment settings.

### Fixed
- Ensured holiday updates and deletions release class occurrence locks and student attendance states after holiday ranges change.
- Fixed `aggregate-classroom-session-manager` visible/hidden filtering errors that could return 500 responses.
- Added HSTS and CSP headers for the EduLog frontend while keeping the default CSP free of `unsafe-eval`.

### Tests
- Added coverage for aggregate classroom session manager edge function behavior, holiday sync/release logic, and Vite security helpers.

### Deployment Notes
- No database migration required.
- To enable native EduLog HTTPS, mount certificate files into `/app/ssl` and set `EDULOG_HTTPS_ENABLED=true`.

## [1.3.3] - 2026-06-14

### Fixed
- Restored missing `v1.3.1` and `v1.3.2` changelog entries.

## [1.3.2] - 2026-06-14

### Fixed
- Bumped package.json version and updated documentation rules in AGENT.md.

## [1.3.1] - 2026-06-14

### Fixed
- Resolved TypeScript build errors in unit tests affecting the deployment pipeline.
- Fixed GitHub Actions warnings regarding Node.js 20 deprecation for the Docker build pipeline.

## [1.3.0] - 2026-06-14

### Added
- Real-time collaborative report editor (Yjs + Supabase + Tiptap).
- Student enrollment and scheduling management system.
- Holiday management integration.
- Global time zone configuration and support.
- Koding code check workflow integration.
- Remote selection visuals and presence tracking for collaboration.

### Changed
- Refactored `AggregateService` to introduce caching mechanisms.
- Removed version display from the navigation bar.

## [1.2.0] - 2026-05-18

### Added
- Report version history tracking and restoration functionality.
- Global incomplete reports view with sidebar functionality.
- About page with version information and changelog display.
- Developer link to GitHub in the About view.
- Support for variable mode selectors in report templates.

### Changed
- Major UI/UX improvements including responsiveness, better SVG icons, and consistent button layouts.
- Replaced older layout patterns with `BasePageHeader` and `MainLayout` with sidebar navigation.

### Removed
- Unused old domain services directories (`Auth`, `Course`, `Classroom`, `Session`) as part of service architecture refactoring.

## [1.1.1] - 2026-05-03

### Added
- Implementation of report editor component with i18n support.
- Student report view integration for viewing historical data.
- Cross-browser clipboard utility integrated into `SessionDetailsView`.

### Changed
- Refactored `OccurrenceCalendar` and `BaseCalendar` components for improved date handling and UI consistency.
- Optimization of `OccurrenceCommandService` for more robust class occurrence management.

### Fixed
- Removal of unused `lastOccDate` variable in occurrence status calculation.

## [1.1.0] - 2026-05-02

### Added
- `ClassroomManagementView` and `SessionDetailsView` for centralized resource administration.
- English and Traditional Chinese localization for the report management system.
- Teacher management functionality including search, selection, and attendance tracking.
- Teaching schedule management and enhanced teacher assignment handling.
- User search functionality by email in `TeacherManagementView`.
- Holiday management in attendance and reporting systems.
- Support for start and end dates in class sessions and teacher assignments.

### Changed
- Upgraded Supabase and added custom Kong entrypoint for JWT handling.
- Major refactor of the service architecture, organizing services into dedicated domain directories (Auth, Classroom, Course, Holiday, Occurrence, Report, Session, Student, Suspension).
- Refactored core services to follow the Command and Query responsibility segregation (CQRS) pattern.
- Enhanced localization support across courses, reports, and teachers.

### Fixed
- Improved error handling for duplicate users in teacher management.
- Enhanced validation and error messages for attendance updates during holidays.

## [1.0.1] - 2026-04-21

### Added
- Status and classroom details to class occurrences.
- Course progress and summary features.
- Teaching day navigation to session details view.
- Customizable attendance and course copy templates.

### Changed
- Improved responsive layout in `SessionDetailsView` for better mobile usability.
- Enhanced auto-save functionality in `ReportEditor`.
- Updated `OccurrenceCalendar` component for compact view and improved navigation.
- Increased font sizes and improved readability in `SessionDetailsView`.

### Fixed
- Row Level Security (RLS) policies for visibility preferences.
- Fixed display condition for "no occurrences found" message.

## [1.0.0] - 2026-04-16

### Added
- Initial release of EduLog.
- Core learning report management and synchronization.
- Real-time student attendance tracking.
- Supabase backend integration with real-time sync capabilities.
