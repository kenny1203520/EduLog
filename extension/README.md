# EduLog Teaching Systems extension

## Project layout

Files are grouped by the runtime surface that loads them. `manifest.json`, `popup/popup.html` and `workspace/workspace.html` list the exact load order.

| Folder | Loaded by | Contents |
|---|---|---|
| `background/` | service worker (module) | `service-worker.js` (connection status, pairing), `workspace-broker.js` (trusted API/storage/source broker), `installation.js`, `editor-panel.js` (opens the side panel for a source tab, 回填 channels) |
| `content/` | content scripts on the source site | `bootstrap.js` (document_start theme boot), `content.js` (toolbar), `editor-prefill.js/.css` (report assistant card: opens the EduLog editor in the side panel, lists the fields a 回填 would change, applies the ticked ones), `dialog-layout.css` |
| `sidepanel/` | browser side panel | `panel.html/.js/.css`: frames the paired EduLog web editor, which keeps its own sign-in there, and relays its 回填 request to the background |
| `sites/orange-apple/` | content scripts and service worker | the corp.orangeapple.co adapter. `core/`: `lexicon.js` (routes, selectors, site wording), `model.js`, `adapter.js` (page matching, scope, restore), `navigation.js`. `pages/`: one file per page kind, registered through `common.js` and run by `index.js` (`report-table.js` runs on every page with the lesson-report table, `dialogs.js` handles modals). `features/`: overview to-do, session cards, roster, quick attendance, attendance export, accounts, report-editor extras, renewal status. `integration/`: EduLog source integration. `site.css` |
| `popup/` | toolbar popup | `popup.html/.js/.css` |
| `workspace/` | `workspace.html` (shell, module) | import and work-record flows: `views/` (shell, read/confirm/done steps, drawers, work log) built with `shared/render.js`; mapping, history sync and review, report skips, i18n; one stylesheet `workspace.css` |
| `shared/` | more than one surface | runtime bridge, UI catalog (`ui-core.js`, `ui-messages.js`), source dates, field mappings, connection and integration cards, IndexedDB work store |
| `styles/` | every surface | design tokens (`edulog-tokens.css`, `ui-tokens.css`); spec in `docs/design/MASTER.md` |
| `tests/` | `npm test`, browser checks | unit tests, Playwright checks, `fixtures/`, and acceptance notes in `tests/acceptance/` |

Another teaching site gets its own `sites/<site>/` folder. Only these folders are packaged; `scripts/extension/release.mjs` (`runtimePath`) rejects runtime files anywhere else.
| `tests/` | `npm test`, browser checks | `unit/` (node:test), `browser/` (Playwright checks and `browser-runtime.mjs`), `fixtures/`, acceptance notes in `acceptance/`; `site-files.mjs` lists site scripts in load order for tests |
## Sync rules: the source wins

- A non-empty source value replaces the EduLog one, including a value a teacher entered. An empty source value keeps the EduLog one.
- Attendance is written as present, absent or not yet taken. Not yet taken counts only for lessons up to today.
- A student missing from the source class roster is marked absent only while EduLog still shows 待點名.
- The source lesson becomes the primary lesson. A secondary entry for it swaps places with the primary one. A source lesson the report does not have replaces the primary entry of the same course; the old lesson’s completion and progress are cleared unless the source states its own. A primary entry belonging to another course is kept, and the lesson is added.
- The confirm step shows each difference as a choice between the EduLog value and the source value, with the source preselected.
- The source internal record is saved to 課堂筆記/紀錄: `[corp.learning_status:CODE]` block, the internal notes, then a `[corp.typing_error]` block for the staff-only field. Keep the markers; back-filling reads them.
- Free-text fields can be combined: the box starts with EduLog then the source, and what it shows is written. EduLog text holding the whole source value is kept by default.
- After a sync, and with 只核對，不寫入, EduLog is read again and compared with the source field by field (`workspace/sync-verify.js`).
- Needs migrations `2000010_extension_source_overwrite.sql` and `2000011_extension_lesson_replace.sql`; restart the server so they are applied.

## Test delivery and releases (current)

The authoritative release is the source commit in `release.json`, not one of the historical ZIP filenames below. Run `npm --prefix extension run package -- --channel beta --version 0.1.1.2` from the repository root to package committed runtime files with a fixed sideload ID. Output: `extension/dist/beta/` (ZIP, SHA-256, release metadata and tester instructions). Version/name/key are injected into the archive; the source manifest remains shared.

See [tester installation and updates](../docs/deployment/extension-testing.md), [CI/CD and store setup](../docs/deployment/extension-release.md), [credential handling and security setup](../docs/deployment/extension-security.md), and [store listing preparation](../CHROMEWEBSTORE.md). Historical acceptance entries below describe individual changes, not the latest distributable or the current full migration chain.

Release archives, checksums, browser recordings/screenshots and local credentials are excluded by `.gitignore`; runtime source, synthetic test fixtures and acceptance documents remain versioned. Historical ZIPs and `scripts/package-side-load.ps1` have been removed from the current tree. Use the Node.js packaging command above for new deliveries; references to the old script in earlier acceptance records describe their original verification only.

## Current build: precise stale-preview recovery (0.1.0)

Stale-preview diagnostics now use the same target-version calculation as preview and apply, so unchanged earlier rows are not mislabeled when a later row changed. History-to-session reconciliation reports a changed occurrence only when it can identify it safely. Recovery checks the server checkpoint first, then rechecks the original unsubmitted batches with their existing keys; it never applies automatically. Apply migration **1000137** and deploy the matching API. See [acceptance record](./tests/acceptance/ACCEPTANCE-preview-stale-precision.md). Package: `extension/dist/EduLog-Teaching-Tools-0.1.0-preview-stale-precision.zip`.

## Current build: identifiable stale-review summary (0.1.0)

Stale preview review items identify the student, course, enrollment, lesson date, destination, affected fields and available source/target values. “Go to review” opens the matching report in the existing history editor, clears list filters only for navigation, and focuses the affected field. The report editor requires a fresh per-field choice and saves that decision locally; the summary remains available until the original unsubmitted batch is previewed again. Re-preview updates the original batch row and keeps its batch and reconciliation keys. Applied batches remain immutable, and unresolved reports cannot be applied. No API or database migration was added. See [acceptance record](./tests/acceptance/ACCEPTANCE-stale-review-summary.md). Package: `extension/dist/EduLog-Teaching-Tools-0.1.0-stale-review-summary.zip`.

## Current build: workspace transport and draft recovery (0.1.0)

Work drafts are stored in the extension page's IndexedDB after a small background authorization check; complete draft bodies no longer cross the runtime message channel. Save feedback distinguishes unsaved, saving, saved, failed, and uncertain results. A failed save pauses preview, keeps the current work and batch identifiers, and offers an explicit retry. A retry rechecks the existing job rather than creating another one. No server endpoint or SQL migration was added. See [acceptance record](./tests/acceptance/ACCEPTANCE-workspace-transport-recovery.md). Package: `extension/dist/EduLog-Teaching-Tools-0.1.0-workspace-transport-recovery.zip`.

## Current build: class page teaching assistance (0.1.0)

Class reports default to the source site's selected session, with an optional three-week comparison. Comparison keeps student identity and the header visible, gives each week its own compact status summary, and confines narrow-screen horizontal scrolling to the comparison table. Class menus and native controls share the site theme. Teachers can open a previous-teaching summary on demand; the extension reads only that enrollment, uses an exact source date, and never submits the source form. No server endpoint or database migration was added. See [acceptance record](./tests/acceptance/ACCEPTANCE-class-teaching-assistance.md). Package: `extension/dist/EduLog-Teaching-Tools-0.1.0-class-teaching-assistance.zip`.

## Previous build: history list scrolling repair (0.1.0)

The desktop history list is independently scrollable by wheel and keyboard, while the editor and page keep their positions. Mobile continues to use page scrolling. Ordinary reports keep their full-width row and batch-selectable reports retain a 44px selection target. Preview assembly includes only validated `history` and `bind` records. No API or database migration is required. See [acceptance record](./tests/acceptance/ACCEPTANCE-history-list-preview-fix.md). Package: `extension/dist/EduLog-Teaching-Tools-0.1.0-history-scroll-recovery.zip`.

## Previous build: verified mapping identity (0.1.0)

The mapping review preserves confirmed student/enrollment selections when a reliable student ID or course code is filled in later, but only when the server verifies that the source link still points to the same EduLog relationship. A name difference under the same reliable student ID is a warning and does not change the EduLog name. True identity/course conflicts remain blocked; temporarily unavailable targets preserve the selection and ask for a recheck. Apply migration **1000133** and deploy the matching API before using identity enrichment. See [acceptance record](./tests/acceptance/ACCEPTANCE-history-mapping-validity.md). Package: `extension/dist/EduLog-Teaching-Tools-0.1.0-mapping-validity.zip`.

## Previous build: teaching on the source site, synchronization in the workspace (0.1.0)

This rebuild covers the popup, contextual toolbar, all 12 supported source page types, the report assistant, workspace and pairing/device entry. Review exceptions in a single list/editor, then confirm one sync summary. Steps reflect actual review and transaction evidence. Shared Traditional Chinese/English preferences update extension controls in place; source text stays unchanged. Differences show source/EduLog sides and paragraph changes; outcomes and resumable records distinguish verified writes from pending review.

Use `extension/dist/EduLog-Teaching-Tools-0.1.0-skip-review-reconfirm.zip`. It adds remembered skip decisions, recheck reminders, numeric lesson ordering, and a batch action for confirming selected skipped reports. Apply migration **1000132** and deploy the matching API before enabling cross-device skip memory. See [skip review deployment](../docs/deployment/extension-skip-review.md) and [acceptance record](./tests/acceptance/ACCEPTANCE-skip-review-reconfirm.md). Version remains **0.1.0**; the extension never submits the source teaching form.

## Previous build: student review and localization (0.1.0)

This update adds student-level history grouping, temporary exact-name groups when source student IDs are missing, explicit admission splitting, course/material review before enrollment confirmation, and Traditional Chinese/English workspace localization. It reuses the current API, database and import contract; **no new migration or endpoint is required**. Use `extension/dist/EduLog-Teaching-Tools-0.1.0-student-review-i18n.zip`, reload the extension and recheck pairing. The manifest stays **0.1.0**. Automated results and pending live checks are in `./tests/acceptance/ACCEPTANCE-student-review-i18n.md`.

The interface follows verified server capabilities. If a capability is unavailable, the affected operation stays blocked and the workspace offers a connection recheck or diagnostics without displaying migration-number prompts. Source names, course labels and report evidence remain in their original language when the workspace language changes.

The workbench defaults to all readable admission history: read and validate, handle exceptions, review one synchronization summary, then view results. Confirmed same-student/course enrollment mappings remain valid across class differences. Each dated report is routed only to a legal effective occurrence; the enrollment relationship remains unchanged. Otherwise, the record is saved as durable enrollment history, including allowed teaching text and location evidence. Unknown dates, ambiguous same-day identities and nonempty overwrites require explicit review. Internal notes are separately selected.

Saved history is available in the student's and enrollment's report pages and as explicitly selected assistant templates. Unbound history does not count toward rosters, attendance or unfilled reports. Linked history is not duplicated in report lists. Local drafts/checkpoints retain the seven-day and completion/cancellation cleanup rules; confirmed server history is durable and is not deleted when a local work is cancelled.

New synchronization requires `enrollment_history_reports` and `per_occurrence_report_routing`. Legacy jobs retain their original batch keys and checkpoints. Date-specific roster results state when the source cannot prove a complete class roster. Production sideloading/RBAC/native zoom and Docker build remain pending; isolated tests are documented separately.

The sections below document earlier capabilities and remain relevant to legacy jobs; their migration floors and local-only evidence descriptions are superseded by this release section.

## Clear theme and connection management (0.1.0)

The interface style is **EduLog 清晰主題** (EduLog Clear theme). Use **套用清晰主題** to apply it and **使用原站主題** to return to the supported website's style. It remains available without pairing.

The popup and site integration panel open a dedicated workspace with two tabs, **匯入** (讀取 → 確認 → 完成) and **工作紀錄**. Report prefill lives in the report assistant on the source site's report editor. The 確認 step lists only exceptions, each decided inline (use an existing student/enrollment or create one); the full mapping workbench, classroom/class/course memory, sync fields and maintenance actions are in the 「進階：全部對應」 drawer. 確認並同步 previews and writes in one step and stops on a difference screen only for conflicts, blocked rows or a stale preview. After pairing and installing migrations 1000118–1000122, current-class import, enrollment reconciliation, effective-roster verification and report prefill are available. The workspace shows the source site/class and destination instance. UI styling still works without pairing; extraction starts only after the user requests it.

Before running this API version, apply migrations through **1000122** in order (including **1000116**, **1000117**, and **1000118**), restart the API and reload the unpacked extension. Save drafts before refreshing existing source tabs, then recheck the connection. The manifest remains **0.1.0**. Existing paired tokens can be adopted when that browser rechecks its connection; other unidentified legacy rows remain intact. The workspace requires `catalog_v1`, `multi_course_import` and `mapping_memory`; student-wide reconciliation additionally requires `student_enrollment_catalog` and `enrollment_reconciliation`. A missing migration displays an upgrade instruction.

Each browser profile generates a random UUID in extension-local storage. This is an installation identifier, not a hardware identifier or fingerprint. Browser/OS labels are coarse descriptive metadata; users can name the connection during pairing or rename it in EduLog. Same-installation pairing atomically replaces earlier tokens for that user and extension origin. Other installations and unidentified legacy tokens are preserved. Clearing extension storage or reinstalling creates a new installation identity.

Legacy adoption cannot supersede an already active known-installation authorization. It fails safely if another pairing has won; stale background verification does not overwrite newly saved pairing data. Reconnect from the current popup if a legacy credential cannot be adopted.

The web settings list refreshes every two seconds while a pairing request is pending/approved, every ten seconds otherwise, and immediately when the tab regains focus/visibility. Polling pauses in hidden tabs. Approval keeps the request visible until claim completes. Background refreshes retain rows and typed names; failures offer a manual refresh. Revocation requires confirmation showing the name and short connection ID.

Verification uses synthetic fixtures only. Run the isolated database test with `node supabase/tests/web_extension_installations.mjs <pglite/dist/index.js>`, or run `web_extension_installations.sql` against a disposable PostgreSQL database after applying the migrations. The web fixture is available at `/tests/fixtures/extension-connections.html` on a temporary Vite server at port 5199; `app/tests/extension-connections-browser.mjs <playwright/index.mjs> <screenshots-directory>` tests its layout and native dialog keyboard behavior in isolated Chrome/Edge profiles.

This directory contains the Manifest V3 Chrome and Edge extension source. Load it as an unpacked extension from `chrome://extensions` / `edge://extensions` while developing.

The extension connects to a self-hosted EduLog system. The user enters that server's origin and grants access only to that origin. Configure its `API_EXTENSION_ALLOWED_ORIGINS` with the exact `chrome-extension://<id>` origin before pairing. Production servers must use HTTPS; localhost is allowed for development.

Site-specific matching is isolated in `./sites/orange-apple/` (`core/adapter.js` and `core/lexicon.js`); the shared panel and connection flow use generic teaching-system terminology. The initial adapter is scoped to `corp.orangeapple.co` in both that adapter and the manifest's host match. Adding another teaching system means adding a separate adapter and its narrowly scoped manifest match.

UI improvements are enabled by default, independently of pairing or API availability. The adapter improves the teacher overview (`/`), class list (`/courses/dt`), class workspace (`/courses/dt/:id`), report grid (`/courses/dt/:id/lesson_reports`, including the dynamically loaded workspace tab), student learning history (`/dt_admissions/:id`), calendar (`/calendar`), and monthly unfilled list (`/admissions/month_unfilled_report`). The report edit modal has its own lifecycle, grouped fields, accessible labels and a keyboard-operable rating selector that updates the original radio inputs. Native forms, handlers, validation and submission remain in control. Unknown and access-denied pages retain their original UI. The toolbar and popup can switch improvements off; this preference is stored per adapter and synchronized across open supported pages.

Turbo navigation, frame updates and cache preparation restore/reapply the UI without cloning source forms. Search text is held only for the current page; only the UI enabled preference is saved. Styling is scoped to an opt-in document attribute and the shared toolbar has isolated styles. No teaching data is automatically exported.

Current-class import captures stable student/enrollment/report identifiers from known links and can read that class's report list and captured student-history paths. Select destination classroom/course/class and explicitly match students, enrollments, dated occurrences and reports. Same names never merge automatically. Missing IDs, full dates, schedules or course identities are marked for handling; the extension does not infer them. Reports with at least one verified teaching field can import even when comments are blank; unmapped materials/options and incomplete fields stay marked for handling. A reliable source report-edit URL is saved as the report link. Review differences before writing; conflicts keep EduLog unless explicitly selected. Batches use at most 50 records and the API's request-size limit, with atomic mappings/writes and replay-safe checkpoints. New students are grouped with a complete enrollment.

Report prefill is available as an isolated panel inside a recognized native report editor. The panel first looks up the mapped student, enrollment and exact lesson date. A unique match opens a preview; otherwise, the teacher can search accessible reports as templates and explicitly confirm identity/date differences. Each native field is reviewed separately; existing values stay unchanged unless overwrite is confirmed, and internal notes require a separate opt-in. Applying rechecks the native form fingerprint and report version, writes selected values through native controls, and leaves submission to the teacher. The state remains **待人工送出／待確認**; no successful-submit observer or confirmation endpoint is enabled. All-visible-class collection, unknown form options, and confirmed submission remain release gates requiring reliable samples and live acceptance. Student detail pages (`/students/:id`) remain unsupported until an accessible sample is available.

Checkpoints and collected teaching data live in trusted extension IndexedDB, bound to instance/user, for at most seven days. Completed/cancelled import payloads and pending native-form payloads are cleared. Closing the popup or restarting the worker does not discard saved checkpoints. Changing instance/user or navigating the source stops mismatched work; already collected imports can resume after the source tab closes. Cancelling preserves committed batches. Retrying a pending-record write never reapplies or submits the source form.

Verification refreshes the frontend settings URL from `/api/extension/v1/me` for existing pairings. Configure `EDULOG_WEB_BASE_URL` on the API with the browser-visible frontend URL, including any port or path prefix. The API address is never used to guess the frontend address. See [workspace deployment and sample gates](../docs/deployment/extension-workspace.md).

Class cards and calendar status describe only the data currently loaded by the website. Source slot numbers are not converted into guessed clock times. The list/matrix choice, local filters, week selection and student expansion stay in page memory and are not uploaded or persisted in extension storage.

The popup displays setup, pending approval, connected overview, reconnect, or retry according to verification status. Temporary failures preserve credentials. Connected users can open integration settings, recheck, or change the server; cancelling server editing retains their current pairing. Diagnostic details and request IDs appear in a disclosure.

If the extension is reloaded while a teaching page is open, both synchronous and asynchronous context errors are caught. A single notice asks users to save edits before manually refreshing. Local UI switching and native forms remain usable; preference changes cannot be saved until the page is refreshed. Background failures allow retry without discarding pairing.

## Verification

Install the app development dependencies, then run `npm test --prefix extension`. The tests use the app's existing jsdom dependency and minimized, synthetic fixtures with no login tokens or saved extension overlays. They cover native DOM restoration, unsent input, event handlers, filtering, week selection, preferences, and Turbo updates.

Workspace verification: `node extension/tests/browser/workspace-browser-check.mjs <playwright/index.mjs>` runs isolated installed Chrome/Edge with mocked API responses at 360/390/768/1024/1440px, plus native IndexedDB ownership/retention checks. Screenshots stay in ignored `extension/tests/artifacts/workspace/`. Database verification: `npm run test:extension-db --prefix server` uses the locked PGlite development dependency and executes 1000118–1000120 in an isolated synthetic schema, including permission checks, native report lifecycle, optimistic memory edits, multi-course imports, replay and rollback. This update passed that execution. `node extension/tests/browser/mapping-memory-browser-check.mjs <playwright/index.mjs>` verifies Chrome/Edge multi-course and remembered mapping flows at all five widths. These checks do not apply migrations to your real database or submit real teaching data.

For an optional Chrome/Edge visual and keyboard check, run `node extension/tests/browser-check.mjs <playwright/index.mjs> [screenshots-directory] [saved-site-css-directory]`. On Windows it uses the standard installed Chrome/Edge executables, isolated headless profiles, synthetic pages, and blocked external requests. This checks 360, 390, 768, 1024 and 1440 CSS pixels, plus 720 CSS pixels at DPR 2 to represent 1440-pixel desktop layout at 200% zoom. Native browser zoom and live unpacked-extension verification remain separate manual checks. Geometry assertions cover avatar proportions, modal width, textarea height, caption placement, rating containers, normal-flow submission controls, and empty table visibility.

The UI repair preserves provider classification backgrounds, excludes hash menus from current-page navigation, keeps search/week controls outside report scrolling, and scopes calendar status to the selected region. Native cell-only updates refresh existing controls; structural changes preserve focus, caret and table scrolling, and do not regroup an unchanged open report form.

Account pages are now included: monthly teaching hours (`/my/hour`), personal profile (`/my`), and profile editing (`/my/:id/edit`). The hours filter stays a native GET form; empty loaded months have an explicit message and financial amounts are never recalculated. Profile editing retains native fields, uploads and validation, with a collapsed password section that reveals native validation failures. No profile values are copied to extension storage or EduLog.

Hours filters support direct and nested year/month selects, including existing native labels. Labels are inserted beside the actual select, preserving its form ownership, current value and handlers. Incomplete filter structures stay native. A failed page or dialog enhancement rolls back its changes, releases the loading state, and shows one notice with a local **套用清晰主題** retry control. Automatic retries stop for that visit; the saved theme preference is unchanged. Restore is idempotent and retains native replacement controls during partial updates.

If Chrome still lists an earlier `insertBefore` error after updating, distinguish stored error history from a newly reproduced exception. Reload the existing extension from its configured unpacked folder, save drafts before refreshing old site tabs, and clear the extension's stored errors before reproducing. An error recorded by an old content script can reference an earlier line number even while the error viewer displays the updated file. Validate a newly opened supported tab and its current console; do not reinstall or delete extension storage, which would discard pairing and installation identity.

Focused regression check: `node extension/tests/browser/hours-browser-check.mjs <playwright/index.mjs> <screenshots-directory> <saved-site-css-directory>`. It uses synthetic nested filters in isolated Chrome/Edge at 360/390/768/1440px, tests native GET query parameters, keyboard order, theme switching, simulated Turbo rendering and forced enhancement failure/recovery. No real site queries or account changes are submitted.

On narrow screens the report grid places the selected week beside a compact student column; course, attendance and student actions expand in place using the original nodes. Week controls stay together. The independently managed report, teaching-note and student-assessment modals preserve native close and save behavior; teaching notes never display an inferred saved status. Unrecognized dialogs, including student account settings and sign-in dialogs without reliable samples, remain native. See [the acceptance record](./tests/acceptance/ACCEPTANCE.md) for automated results and pending real-site checks.

After updating, reload the unpacked extension and save edits before refreshing already-open supported website tabs to load the new scripts and styles. Restart the API to enable the new `settings_url` response; existing pairings do not need to be recreated.

No extension credential is exposed to the site content script. The PKCE verifier is held in extension storage, and the API token remains restricted to the extension origin and dedicated integration routes.

## 0.1.0 sideload acceptance

### Shared mappings and selective synchronization (1000127)

Migration **1000127_extension_shared_mappings_and_sync_preferences.sql** adds account-scoped synchronization defaults and makes validated non-lesson field mappings reusable across courses. Lesson mappings remain course-scoped. The workspace can override defaults for one work or one report; excluded fields are removed from both saved history and occurrence-report writes. If every field is excluded, no empty report is created and the history remains unlinked. Wide-screen report differences show source and EduLog side by side; narrow layouts stack the same labeled values. See [the 1000127 acceptance record](./tests/acceptance/ACCEPTANCE-1000127.md).

Startup now runs at `document_start`; page enhancement runs at `document_end`. A neutral loading state hides the main page for at most a 300ms timer while preferences/DOM readiness are unresolved. Failure or timeout shows the native page and a local enable control. A late preference response is remembered for a later visit and does not switch the already displayed page. Unknown routes are shown natively; preferences are requested when Turbo first enters a supported route.

The document mode survives native DOM cleanup for Turbo snapshots. Public page/frame render hooks retain Turbo's renderer and apply enhancements before releasing the loading state. Ordinary updates are coalesced once per animation frame; unchanged forms/dialogs and the shared toolbar retain their native nodes. This theme lifecycle adds no permissions or website storage reads. The workspace's integration APIs and trusted storage are separate; site scripts never receive credentials.

Startup recordings: `node extension/tests/browser/startup-browser-check.mjs <playwright/index.mjs> <recordings-directory>`. This runs parser-time scripts on isolated synthetic pages in Chrome/Edge at 390/1440px, samples animation frames, and saves WebM recordings. These are deterministic render-hook simulations, not proof of real-site Turbo behavior or actual unpacked-extension injection. Live sideload checks remain separate in the acceptance record.

The manifest stays at `0.1.0` until release; Git commits identify development progress. Extract the runtime ZIP into a folder, enable Developer mode in Chrome/Edge extensions, and choose Load unpacked. For an existing installation, update its folder and choose Reload. Save edits before refreshing old website tabs.

Verify the ten supported pages at desktop and narrow widths without pairing. Include the hours filter, profile view, profile editing, native region/date selection, list/matrix switching, student filters, week selection, history disclosure, and empty monthly lists. Open a report, change attendance and rating with keyboard controls, and toggle UI improvements through the popup: native draft fields, checkbox values and focus must remain intact. Check teaching-note and assessment dialogs; close/reopen each modal, navigate with Turbo, and return to confirm there are no duplicate controls. Any real report submission is performed manually by the user; automated synthetic checks do not establish production submission success.

## Multiple courses and confirmed memories

Choose a destination classroom/class, then use the **來源課程** and **學生與報名** lists to edit one item at a time. Desktop shows the list beside the editor; screens at or below 768px use a list/editor switch with **返回清單**. Search, filters, selections and scroll positions stay in the current work. Saved mappings are summarized in the list. Confirmation stays on the current item, retains focus/scroll, and reports progress or errors inside that editor. A completed active item stays in the pending list until another selection or an explicit filter change.

Every admission has a source summary and a **查看原站報名** link where a reliable identity exists. **擷取原文** is collapsed by default, contains only allowed teaching fields and provenance, and is stored with the trusted IndexedDB snapshot. It never enters import API payloads. Older work can use **補讀來源資料** to supplement the same source IDs without discarding choices; identity changes require confirmation. Completion/cancellation or the existing seven-day limit removes stored evidence and view state.

Target options use concise names and short IDs; selected relationships, recommendation reasons and student/admission links appear separately. EduLog links use validated `settings_url`, preserving the frontend host, port and path prefix. A missing frontend URL asks for connection recheck. Admission statuses use the shared Traditional Chinese dictionary; unknown codes remain visible in details. Exact names remain suggestions. Missing student IDs permit only manual existing-student choices tied to that admission. Existing-target confirmation persists before importing; newly created targets, admission memory and label-only course rules commit with the import transaction. Existing classes append explicitly approved courses without removing old courses or changing schedules. Saved mappings can be rechecked, edited or cleared independently. This UI update needs no additional migration or API endpoint.

Deploy through **1000123_extension_report_candidates.sql**, restart the API, reload the extension and recheck connection before opening the workspace. Version remains **0.1.0**.

## Enrollment reconciliation (1000121)

Roster headers distinguish grade, course and registration date. Payment status is never mapped to enrollment status, and an expected course-start hint is not a registration date. Each source admission keeps its own student/course identity. Old grade-based snapshots require **補讀來源資料**; identity changes stop automatic reuse until reviewed. Remembered choices and existing EduLog data are retained.

**查詢既有報名** reads a selected student's accessible enrollments across classes and courses. Results show the class schedule, course, localized status, date, differences and an EduLog link. **重新核對此筆** refreshes current enrollment relationships and readable single-lesson transfer records. These reads do not infer permanent transfer history or decide which system is correct. Handle transfers in EduLog, return and recheck. No transfer mutation is exposed to the extension.

New enrollment requires a completed student-wide lookup and an explicit review checkbox; an existing exact match must be selected instead. **保留 EduLog 並略過此筆** preserves choices and excludes that admission and its reports from writing. Related records with unresolved identity, class/course or known transfer-target differences stay unimported. Capability flags `student_enrollment_catalog` and `enrollment_reconciliation` require 1000121; older servers offer upgrade guidance. Class labels include weekly/monthly/specific-date schedules, Sunday zero and short IDs.

Before previewing selected reports for existing enrollments, the workspace refreshes readable reconciliation records in bounded pages. A moved source occurrence, superseded target, missing date or failed check excludes the related report. No report is moved between occurrences. Schedule display supports multiple rules; class creation/import still follows the existing complete weekly-schedule write contract and does not infer monthly or specific-date writes.

## Mapping tabs and duplicate preview recovery (0.1.0)

Mapping lists reconcile buttons by section/item identity on source supplement and work restoration. Courses and admissions retain independent search, filter, selection and scroll state; an old selected key cannot display another tab's editor. Valid remembered admissions are checked after restoring the input choices. Supplement invalidates old readonly enrollment lookups; query existing enrollments again before creating a new enrollment, without saving unchanged mappings again.

Import batches reserve student/enrollment dependencies before packing, include each `kind + source_id` once, and enforce both the 50-row limit and complete request bytes. Identical duplicate rows collapse; conflicting duplicate identities stop locally. The API still rejects duplicates with 422. Chinese guidance appears in the operation status; diagnostics retain the original validation fields and request ID.

For an old preview rejected with **Duplicate source IDs**, reload the unpacked extension and reopen its workspace. In **工作紀錄**, choose **繼續確認對應**, retain the existing choices, then generate differences again. No clearing of IndexedDB or re-pairing is required. Local preflight runs before replacing a preview/job. New batch keys are saved before previewing, so a failed preview can be reopened. Work with written or uncertain checkpoints must use **檢查並續傳**; original submitted keys/rows are never normalized or regenerated. This update requires no migration or API runtime change.

Synthetic acceptance: `node extension/tests/browser/mapping-memory-browser-check.mjs --reconciliation` verifies cross-class results, error/retry, external correction/recheck, no duplicate default, per-row skip and no transfer writes in Chrome/Edge at 360/390/768/1024/1440px and a 720px/DPR2 approximation. Native 200% zoom and real installed-extension read/write acceptance remain separate release gates. Run `npm run test:extension-db --prefix server` to execute 1000118–1000122 with isolated permissions, transfer visibility, completion verification and rollback checks.

## Import result verification and embedded prefill (1000122)

`PATCH /imports/:id {status: complete}` only updates the old job state and is no longer used by the extension to claim synchronization. The extension now checks every expected idempotent batch with `POST /imports/:id/complete`, reads its checkpoint/result summary through `GET /imports/:id`, and compares selected enrollments against EduLog's effective roster for the chosen local date. Results are separated by students, enrollments, occurrences and reports, with waiting, unchanged, skipped and failed data kept distinct. Unresolved mappings or roster differences remain visible as work to handle; they are not reported as a full sync.

Import snapshots include source reports only when they contain at least one verified teaching field. A reliable OrangeApple report-edit URL is stored as the report's `external_link`; existing content or a different link remains a conflict for explicit review. Effective-roster verification uses the configured class timezone and identifies missing/extra enrollments without deleting pre-existing EduLog records. Work history loads local IndexedDB and server-side records independently; a failed local database connection is reopened safely, while a failed history source offers its own retry.

Inside the native report editor, the isolated **EduLog 報告預覽** panel searches by remembered enrollment and complete lesson date. It opens a unique match for preview, or lets the teacher search reports as templates. Nonempty native fields are preserved unless each overwrite is checked; internal notes require separate confirmation. It validates the form fingerprint and report version before applying values through native controls. It never ticks the original confirmation box or submits the website form. The teacher must inspect and submit manually.

Apply **1000122_extension_import_verification.sql** after 1000121, restart the API, reload the extension and recheck the pairing. Automated checks use synthetic browser forms and isolated database fixtures only; this does not replace user verification on the selected test class, actual Chrome/Edge side-loading, native 200% zoom or manual website report submission.

## One-time transfers and report imports (1000125)

An existing enrollment may be explicitly mapped to a source admission when the student and course match, even if its saved class session differs. This confirms only the source-to-enrollment identity: it does not change the enrollment's class, course, student, or schedule. The mapping remembers the enrollment's current relationship version and must be reviewed again if that relationship changes.

Reports for a different class session remain blocked unless the selected report date has a readable, effective, non-cancelled single-lesson transfer into the selected session and the enrollment is on that session's effective roster for that date. Cancelled, superseded, missing, date-mismatched, or inaccessible transfer evidence blocks the report. The import does not move the enrollment or create a duplicate enrollment for the transferred lesson. Older servers remain safe and block this case with an upgrade message.

Apply **1000125_extension_transferred_occurrence_import.sql** after 1000124, restart the API, update/reload the extension, and recheck the connection. The `transferred_occurrence_import` capability is available only when the new workspace migration is installed. Run `npm run test:extension-db --prefix server` for the isolated migration, permission, roster, transfer, idempotency and rollback checks. Actual Chrome/Edge sideloading, production RBAC and live transfer records remain separate acceptance steps; the website report is still submitted manually.

## Date questions and responsive report assistant (1000123)

The native report editor now keeps its own form on the left and the isolated EduLog assistant on the right at widths of at least 1200px (56/44, dialog max 1440px). Narrower windows switch between the existing panes without replacing controls, events or drafts. The native close control and source target summary remain visible. Collapsing the assistant restores the original layout.

Strict calendar parsing accepts full ISO/slash/dot/Chinese dates and partial month/day values. A missing year is resolved only from unique reliable source evidence or matching report-ID history. Otherwise the teacher confirms the full lesson date. Conflicting source evidence requires explicit acknowledgement. Temporary date and enrollment answers are marked **使用者確認**, survive reopening the same report with unchanged evidence in the current document, and never create permanent identity mappings or modify the source website. Enrollment answers are bound to the paired instance and user. Refreshing the source clears these document-local answers.

Candidate groups distinguish exact-day matches, the same student's same-course reports across enrollments, and other courses. Fallback same-course reports load automatically when the exact group is empty; other courses load on expansion. The server orders by distance to the target day before paging (50 maximum), with past dates first for ties and stable IDs last. Scoped cursors, readable class/material labels and signed day offsets require **1000123** and `nearest_report_candidates`. Without a confirmed target day the assistant explicitly sorts from today in the source timezone. Selecting another day or enrollment is template use requiring confirmation.

Reviews group attendance, progress, ratings, feedback/contact and internal notes. Native nonempty values require per-field overwrite consent; internal notes require separate consent. Completion false is never matched to completed, missing values remain missing, and rich text is converted to plain paragraphs. Apply rechecks the native fingerprint, date, current target and report version, reports actual field outcomes, and never ticks the source confirmation checkbox or submits the form. Rechecks preserve selected-report drafts and focus/caret; late responses cannot overwrite a newer selection.

Package: `dist/EduLog-Teaching-Tools-0.1.0-report-assistant.zip`. Apply only pending migrations through 1000123, update/restart the API, reload the extension, save native drafts before refreshing source tabs, and force a connection recheck. Synthetic browser checks: `node extension/tests/browser/editor-date-browser-check.mjs <playwright/index.mjs>` (or installed `playwright` with no argument). Real installed-extension acceptance and native 200% zoom remain manual release checks.


補填課堂紀錄（/admissions/unfilled_report）支援清晰主題與窄螢幕逐筆卡片；獨立報告編輯頁（/dt_admissions/:admissionId/reports/:reportId/edit）支援預填，不作為班級匯入來源。更新側載包為 EduLog-Teaching-Tools-0.1.0-unfilled-rating-editor-fix.zip。本次無新增 migration；瀏覽器與 corp 實站驗收項目請以 tests/ACCEPTANCE.md 狀態為準。
