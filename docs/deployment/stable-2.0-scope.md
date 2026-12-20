# EduLog 2.0 stable scope (DRAFT)

> **Status: decisions recorded 2026-12-20; features and checks still open.** The maintainer decided rows 8, 9 and 10 and the release cadence (see section 3). The other proposals stand unless changed. The next release is still an alpha (**v2.0.0-alpha.14**); stable 2.0 follows only when every row is done or deferred and the section 4 checks pass.
>
> Drafted 2026-12-12 from the router, the API routes, `CHANGELOG.md` (alpha.1 to alpha.12) and the alpha.12 release notes; updated 2026-12-20 against `develop` after alpha.13.

"Automated" in the criteria means a check that already runs in CI. Everything else is a manual check in an evaluation deployment, as the [stable promotion criteria](alpha-roadmap.md#stable-promotion-criteria) require.

## 1. Shipped features proposed for 2.0

| # | Area | What it covers | Proposed acceptance criteria | Proposal |
|---|---|---|---|---|
| 1 | Sign-in and sessions | Email and password, email OTP and magic links, SMS, SAML, passkeys, MFA with recovery codes, built-in and custom OAuth/OIDC providers through the API callback bridge; cookie sessions that expire after 8 idle hours or 30 days | Automated: API auth tests and the image smoke's authentication boundary. Manual: sign in with each provider **actually configured for the first deployment**, enrol and use MFA, recover with a code, sign out | In 2.0 (only the providers you configure) |
| 2 | Accounts and approval | Self sign-up with approval, invitations, default roles, disabled accounts, account settings and sign-in methods card | Manual: invite, approve, reject and re-enable a user; a pending user cannot see data | In 2.0 |
| 3 | Roles, permissions and audit | Scoped teaching roles with inheritance and exclusions, system roles, audit log | Automated: RLS and RPC integration gate, RBAC router tests. Manual: a teacher sees only assigned classrooms | In 2.0 |
| 4 | Students | Student list and profile, contacts, credentials, schools history, suspensions | Automated: student router and mutation tests. Manual: create, edit and archive a student | In 2.0 |
| 5 | Courses, classrooms and schedule | Courses with progress, classrooms, sessions and generated occurrences, holidays, attendance | Automated: occurrence generation tests. Manual: create a classroom with a weekly session, mark a holiday, take attendance | In 2.0 |
| 6 | Enrollment | Enrolment, trial lessons, transfers (including single-lesson transfers and report conflicts), makeup students | Automated: enrollment and transfer router tests. Manual: enrol, transfer one lesson, resolve a report conflict | In 2.0 |
| 7 | Lesson reports | Rich-text report editor, real-time collaboration with recovery, version history, report templates, copy templates, incomplete-reports list, unscheduled reports | Automated: report router and collaboration tests, offline-protection specs. Manual: two teachers edit one report at once; drop the network mid-edit and recover without losing text | In 2.0 |
| 8 | AI report assist | Draft and rewrite help with site and personal providers, quotas, usage log, prompt versions, de-identification rules (Presidio, zh and en) | Automated: AI and de-identification router tests; Presidio image smoke. Manual: one real provider round trip with de-identification on, and one with Presidio stopped (the request must fail without sending text) | **In 2.0, enabled by default** (decided 2026-12-20). Before stable: a site with no provider configured must guide the administrator instead of showing a broken button, and de-identification must fail closed |
| 9 | Browser extension | Pairing with a confirmation code, source-site sync with diff review, filling reports back into the source site, side panel. Since alpha.13: roster and attendance sync, automatic makeups, blank-field fill, per-class sync time | Automated: extension unit tests (520) and the acceptance suite in Chrome and Edge. Manual: one real source-site read and write **again**, because the sync changed a lot after alpha.13 and has only been checked with de-identified fixtures | In 2.0, **including a Chrome Web Store listing** (decided 2026-12-20; see section 4) |
| 10 | External OIDC applications | EduLog as an OAuth provider for opted-in apps: consent screen, grant revocation, data access limits | Automated: OAuth service tests. Manual: approve, use and revoke one client | **Opt-in feature in 2.0** (decided 2026-12-20): off by default; an administrator turns it on. When off, the consent screen and admin UI are hidden and the authorization endpoints refuse |
| 11 | Guided tutorials | 12 lessons with a practice sandbox and saved progress | Automated: tutorial specs and the gate's tutorial-in-dialog checks. Manual: progress carries across two devices | In 2.0 |
| 12 | Public site and legal | Landing page, privacy, terms and accessibility pages, cookie consent, SEO metadata, sitemap and robots | Automated: frontend site smoke on the production image. Manual: legal texts reviewed by the operator before going live | In 2.0 |
| 13 | Accessibility, themes, languages | Native dialogs, keyboard and focus handling, a light, dark or auto theme switch (stored with the display preferences) and dark colours on every screen, one status badge component, zh-TW and en, user time zone | Automated: accessibility gate on every route in light and dark (baseline 0) plus the check for large light surfaces in dark, the raw-palette guard test (no raw colour classes), unit tests. Manual: one pass with a real screen reader (NVDA or VoiceOver) | In 2.0 |
| 14 | Installable app and offline notice | PWA install, update prompt, offline notice | Manual: install, go offline, come back, accept an update | In 2.0 |
| 15 | Database upgrades | Baseline migrations applied by `db-migrate` at start-up, schema checked against the manifest | Automated: fresh-vs-upgraded schema comparison from alpha.12; backup, restore and upgrade with seeded data | In 2.0 |

## 2. Known deferrals (proposed)

| Item | Why | Proposal |
|---|---|---|
| Storage proxy (uploads and downloads) | No frontend Storage calls today; needs a permission-checked signed-URL design first | Defer past 2.0 |
| Extension: import every visible class, confirm a submit | No source-site evidence to build them on safely (capability probe, 2026-12-11) | Defer past 2.0 |
| TypeScript 7 (Dependabot #57) | `vue-tsc` supports only TypeScript 6 | Defer until `vue-tsc` supports it |

## 3. Decisions and questions for the maintainer

Decided on 2026-12-20: question 1 (AI on by default), question 2 (OIDC apps as an opt-in feature), question 5 (the store listing is part of 2.0) and the cadence (next release is alpha.14, not a release candidate). Still open: questions 3 and 4. The proposals in section 2 stand unless the maintainer changes them.


Decided (2026-12-20):

1. **AI report assist (row 8):** enabled by default in 2.0.
2. **External OIDC applications (row 10):** an opt-in 2.0 feature, off until an operator enables it.
5. **Chrome Web Store:** the listing is part of 2.0.

Still open:

3. **Extension features that stay off:** importing every visible class at once (`all_classes_import`) and confirming that a source-site submit succeeded (`submission_confirmation`). The capability probe in CI concluded on 2026-12-11 that neither can be enabled from the evidence available (see `docs/deployment/extension-workspace.md`, "停用能力的樣本證據"). Proposed: defer both past 2.0 unless real source-site samples become available. Agree?
4. **Which sign-in providers** will the first stable deployment enable? Only those need a real-provider check.

## 4. Release checks still open

These come from the alpha.11 and alpha.12 release notes and from work merged after alpha.13 (sync changes, migrations `2000006`–`2000008`, store assets), and are not yet done:

- Real-provider checks for the sign-in methods actually enabled (row 1), one real AI provider round trip with de-identification on (row 8), and a request made while Presidio is stopped, which must fail without sending any text (row 8).
- Chrome Web Store: the manifest has no icons and the listing assets (128x128 icon, 1280x800 screenshots) are not prepared; the listing text is still the BETA wording and the manifest version is 0.1.0. See `CHROMEWEBSTORE.md` and `extension-release.md`, phase 2. A developer account, Workload Identity and the store item ID are the maintainer's.
- Real source-site check of the sync changes made after alpha.13 (makeups, attendance, blank fields).
- Migrations `2000006`–`2000008` are folded into the baseline (databases at alpha.12 or older are not upgraded automatically); the schema manifest compare still needs a check on the real Supabase image.
- Full-stack Storage and Realtime verification in an evaluation deployment. Storage only if it stays in scope.
- Staging acceptance, which was waived for alpha.11.
- Tutorials in Firefox, which falls back to a bottom-sheet card.
- Extension: real source-site read and write, the Edge layout, and resuming on another device.

Closed since alpha.12, for reference:
- Light, dark and auto theme switch, dark colours on every screen, one status badge component, and guards against raw colour classes (#177–#183, #187, #190).
- Dependabot alerts at 0 (#168, #176, #178); the extension's colour theme (#187).
- Nginx start-up files are now checked in the production container (`scripts/frontend-site-smoke.sh`).
- The dark-mode flash on first load is fixed (#162).
- A new student's source enrollment no longer needs a second sync (b293ef9d).
- `vue-toastification` has been replaced (#151).
