# EduLog 2.0 stable scope (DRAFT)

> **Status: draft for the maintainer to edit.** Nothing here is agreed yet. Mark each row **In 2.0**, **Defer** or **Drop**, adjust the acceptance criteria, then link the result from the "Remaining intended 2.0 features" row of [`alpha-roadmap.md`](alpha-roadmap.md).
>
> Drafted 2026-12-12 against `develop`, from the router, the API routes, `CHANGELOG.md` (alpha.1 to alpha.12) and the alpha.12 release notes.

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
| 8 | AI report assist | Draft and rewrite help with site and personal providers, quotas, usage log, prompt versions, de-identification rules (Presidio, zh and en) | Automated: AI and de-identification router tests; Presidio image smoke. Manual: one real provider round trip with de-identification on | **Decide:** in 2.0, or ship disabled by default |
| 9 | Browser extension | Pairing with a confirmation code, source-site sync with diff review, filling reports back into the source site, side panel | Automated: extension acceptance suite in Chrome and Edge. Manual: one real source-site read and write | In 2.0 (see 3.2 for store listing) |
| 10 | External OIDC applications | EduLog as an OAuth provider for opted-in apps: consent screen, grant revocation, data access limits | Automated: OAuth service tests. Manual: approve, use and revoke one client | **Decide:** opt-in feature in 2.0, or defer |
| 11 | Guided tutorials | 12 lessons with a practice sandbox and saved progress | Automated: tutorial specs and the gate's tutorial-in-dialog checks. Manual: progress carries across two devices | In 2.0 |
| 12 | Public site and legal | Landing page, privacy, terms and accessibility pages, cookie consent, SEO metadata, sitemap and robots | Automated: frontend site smoke on the production image. Manual: legal texts reviewed by the operator before going live | In 2.0 |
| 13 | Accessibility, dark mode, languages | Native dialogs, keyboard and focus handling, automatic dark theme, zh-TW and en, user time zone | Automated: accessibility gate on every route in light and dark (baseline 0), unit tests. Manual: one pass with a real screen reader (NVDA or VoiceOver) | In 2.0 |
| 14 | Installable app and offline notice | PWA install, update prompt, offline notice | Manual: install, go offline, come back, accept an update | In 2.0 |
| 15 | Database upgrades | Baseline migrations applied by `db-migrate` at start-up, schema checked against the manifest | Automated: fresh-vs-upgraded schema comparison from alpha.12; backup, restore and upgrade with seeded data | In 2.0 |

## 2. Known deferrals (proposed)

| Item | Why | Proposal |
|---|---|---|
| Storage proxy (uploads and downloads) | No frontend Storage calls today; needs a permission-checked signed-URL design first | Defer past 2.0 |
| Extension: import every visible class, confirm a submit | No source-site evidence to build them on safely (capability probe, 2026-12-11) | Defer past 2.0 |
| TypeScript 7 (Dependabot #57) | `vue-tsc` supports only TypeScript 6 | Defer until `vue-tsc` supports it |

## 3. Questions for the maintainer

1. **AI report assist (row 8):** enabled for everyone in 2.0, or off by default until an operator configures a provider?
2. **External OIDC applications (row 10):** keep as an opt-in 2.0 feature, or defer?
3. **Extension features that stay off:** importing every visible class at once (`all_classes_import`) and confirming that a source-site submit succeeded (`submission_confirmation`). The capability probe in CI concluded on 2026-12-11 that neither can be enabled from the evidence available (see `docs/deployment/extension-workspace.md`, "停用能力的樣本證據"). Proposed: defer both past 2.0 unless real source-site samples become available. Agree?
4. **Which sign-in providers** will the first stable deployment enable? Only those need a real-provider check.
5. **Chrome Web Store:** is a store listing part of 2.0, or is side-loading enough for the first stable release?

## 4. Release checks still open

These come from the alpha.11 and alpha.12 release notes and are not yet done:

- Real-provider checks for the sign-in methods actually enabled (row 1), and one real AI provider round trip (row 8).
- Full-stack Storage and Realtime verification in an evaluation deployment. Storage only if it stays in scope.
- Staging acceptance, which was waived for alpha.11.
- Tutorials in Firefox, which falls back to a bottom-sheet card.
- Extension: real source-site read and write, the Edge layout, and resuming on another device.

Closed since alpha.12, for reference:
- Nginx start-up files are now checked in the production container (`scripts/frontend-site-smoke.sh`).
- The dark-mode flash on first load is fixed (#162).
- A new student's source enrollment no longer needs a second sync (b293ef9d).
- `vue-toastification` has been replaced (#151).
