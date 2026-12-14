# Web brand migration: emerald to brand tokens

The public pages (Landing, Login, the legal pages, 404) and three shared components (`LanguageSwitcher`, `PasswordInput`, `AdditionalLogin`) use the teal + orange brand tokens. The signed-in app still uses raw Tailwind `emerald-*` / `teal-*` classes. This guide finishes that migration. Track progress in [kenny1203520/EduLog#129](https://github.com/kenny1203520/EduLog/issues/129).

## Tokens

All tokens live in `app/src/style.css` under `@theme`. Use the semantic tokens first, and the brand scale only for decoration.

| Token | Use for | Light | Dark (`data-theme="dark"`, or `auto` on a dark system) |
| --- | --- | --- | --- |
| `surface` | page background | #F7FAF9 | #0B1615 |
| `surface-raised` | cards, dialogs | #FFFFFF | #13211F |
| `surface-muted` | chips, table headers, hover fills | #F1F5F9 | #1C2C29 |
| `ink` | body text | #0F172A | #E7F0EE |
| `ink-muted` | secondary text | #475569 | #A7BAB7 |
| `line` | decorative dividers only | #E2E8F0 | #24332F |
| `line-strong` | form control borders (3:1) | #64748B | #6B807D |
| `brand-ink` | brand-colored text and links | #0F766E | #5EEAD4 |
| `brand-soft` | tinted backgrounds, chips | #F0FDFA | #123A36 |
| `brand-muted` | stronger tint, selected or hovered brand chips | #CCFBF1 | #17504A |
| `accent` / `accent-hover` | the one primary action per view, white text | #C2410C / #9A3412 | same |
| `accent-ink` | orange text | #C2410C | #FDBA74 |
| `danger-ink` | error text | #B91C1C | #FCA5A5 |
| `brand-50` … `brand-950` | Tailwind teal scale | | |

Contrast rules that the scale alone does not give you:

- Small text in brand color: use `text-brand-ink`, never `text-brand-500/600` (teal-600 on white is 3.74:1).
- White text on a brand fill: use `bg-brand-700` or darker (5.47:1), or `bg-accent` (5.18:1).
- Control borders need 3:1: use `border-line-strong`, not `border-line`.

## How to migrate a file

1. Run the token codemod. It renames `emerald-*` and `teal-*` to `brand-*` (same shade), then maps raw grays and brand tints to semantic tokens by role (`bg-white` → `bg-surface-raised`, `bg-gray-100` → `bg-surface-muted`, `text-gray-900` → `text-ink`, `text-gray-500` → `text-ink-muted`, `border-gray-100` → `border-line`, `bg-emerald-50` → `bg-brand-soft`, field borders → `border-line-strong`). It is idempotent and prints the classes to check by hand. The full mapping is at the top of the script.

   ```sh
   node scripts/token-codemod.mjs app/src/views/HomeView.vue app/src/layouts/MainLayout.vue
   ```

2. Fix every line the codemod lists under "Check by hand": light text and dark fills are left alone because they usually sit on a dark element (a tooltip, a toast) that looks the same in both themes.
3. Run the accessibility gate (`npm run build --prefix app && node scripts/release/app-a11y-browser.mjs`); `A11Y_DETAILS=color-contrast` prints the failing elements.
4. Check the view in the browser at 375 px and 1280 px, and tick it off below.

Migrate one directory per pull request so each review stays small.

## Dark mode for the whole app

The visitor picks the theme: light, dark or auto (follow the device). It is `<html data-theme>`; `app/index.html` starts it at `auto`, so every page follows the OS color scheme, and the `color-scheme` meta tag lets the browser paint the first frame in that scheme before any script runs (no light flash on a dark system). Do not set `data-theme` on inner elements: it would override the visitor's choice.

- **Control:** `ThemeSwitcher.vue`. The three-option radio group is in Settings and the sidebar; a single button that steps light, dark, auto is in the site header and on the login page.
- **Storage:** key `theme` in functional storage (`consent/storageRegistry.ts`), so it follows the visitor's cookie choice. `useThemeStore` applies it and follows changes from other tabs.
- **First paint:** `app/public/theme-init.js` restores a pinned theme before the page paints. It is an external file because the CSP allows scripts from `'self'` only; `theme.contract.spec.ts` keeps it in step with `applyTheme()`.
- **CSS:** the dark values are written twice in `style.css` (`auto` on a dark system, and pinned `dark`); the contract spec checks that the two lists are identical.

The accessibility gate scans every route in light and dark, and `checkThemeSwitch` checks that a pinned theme beats the system and that the button repaints the page.

Status colours have tokens: `success`, `warning`, `info` and `danger`, each as `-soft` (fill) and `-ink` (text, 4.5:1 on its own fill and on the page in both themes), plus `success-line` and `highlight`. Use them instead of `bg-green-50 text-green-700` and the like.

Status pills use `components/ui/StatusBadge.vue` (`tone`: brand, success, info, warning, danger, neutral; `size`: xs, sm, md; `outlined`), so every pill gets the same fill, ink and shape in both themes. Keep the status in the pill's text: colour alone must not carry it.

Raw palette classes (`bg-white`, `bg-red-50`, `text-gray-700`) do not follow the theme, and axe cannot see the result (a white panel with dark text passes contrast on a dark page). Two guards:

- `src/theme/rawPalette.spec.ts` fails on any raw palette class in a `.vue` or `.css` file under `app/src` (`text-white` on a solid fill is allowed). Use the mapping below.
- The accessibility gate opens each dialog fixture in dark and counts large boxes still painted light (`A11Y_DETAILS=light-surface-in-dark` lists them). Mark a deliberate light surface (a QR code, a paper preview) with `data-light-surface`.

## Raw class to token mapping

Every raw palette class in `app/src` was replaced on 2026-12-14. Use this table for new code.

| Raw class | Token |
| --- | --- |
| `bg-white` | `bg-surface-raised` |
| `bg-gray-50`, `bg-slate-50` | `bg-surface` |
| `bg-gray-100` | `bg-surface-muted` |
| `hover:bg-gray-*` (on a light control) | `hover:bg-surface-muted` |
| `text-gray-900`, `text-gray-800` | `text-ink` |
| `text-gray-700` … `text-gray-400` | `text-ink-muted` |
| `border-gray-100`, `border-gray-200` | `border-line` |
| `border-gray-300` and darker (control boundaries) | `border-line-strong` |
| `bg-{red,green,amber,blue}-50/100` | `bg-{danger,success,warning,info}-soft` |
| `text-{red,green,amber,blue}-*` | `text-{danger,success,warning,info}-ink` |
| `border-{red,amber,blue}-200…400` | `border-{danger,warning,info}-ink/30` (or `/40`) |
| `bg-{red,rose,amber,blue,sky}-600/700` with `text-white` | `bg-{danger,warning,info}-fill`, hover `-fill-hover` |
| small status dots and bars (`bg-red-500`, `bg-amber-500`) | `bg-{danger,warning,info}-ink` |
| `bg-gray-700…900`, `bg-slate-600…900` with `text-white` | `bg-neutral-fill`, hover `bg-neutral-fill-hover` |
| `backdrop:bg-slate-950/50` | `backdrop:bg-scrim/50` |
| `ring-*` / `outline-*` focus colours | the status ink of the control (`ring-danger-ink`, `ring-warning-ink`, `ring-info-ink`), otherwise `ring-brand-ink` |
| `bg-indigo-600` buttons | `bg-brand-700`, hover `bg-brand-800` |
| purple / violet, pink, cyan, indigo as categories | `cat-1` … `cat-4` (`-ink`, `-soft`) |
| `border-white` on a card | `border-surface-raised` |
| `bg-white/20`, `border-white/20` on a dark fill | `bg-current/20`, `border-current/20` |
| `ring-white` focus ring on a dark fill | `ring-current` |
| `shadow-gray-200` and other coloured shadows | dropped (the default shadow works in both themes) |
| `text-white` on a solid fill | kept |
| hex or `rgb()` in a `<style>` block | `var(--color-*)`, or `color-mix(in srgb, var(--color-*) N%, transparent)` for a translucent one |

Fill and category tokens:

| Token | Use for | Light | Dark |
| --- | --- | --- | --- |
| `danger-fill` / `-hover` | solid destructive buttons, error toasts, white text | #B91C1C / #991B1B | same |
| `warning-fill` / `-hover` | solid warning buttons, white text | #B45309 / #92400E | same |
| `info-fill` / `-hover` | solid info buttons, selected toggles, white text | #1D4ED8 / #1E40AF | same |
| `neutral-fill` / `-hover` | tooltips, code, dark secondary buttons, white text | #334155 / #1E293B | #475569 / #334155 |
| `scrim` | dialog backdrops, with an opacity | #020617 | same |
| `cat-1` (violet) | categories, `-ink` text / `-soft` fill | #6D28D9 / #F5F3FF | #C4B5FD / #2A1F4A |
| `cat-2` (pink) | | #BE185D / #FDF2F8 | #F9A8D4 / #3D1529 |
| `cat-3` (cyan) | | #0E7490 / #ECFEFF | #67E8F9 / #0F3440 |
| `cat-4` (indigo) | | #4338CA / #EEF2FF | #A5B4FC / #1E2250 |

`cat-N-ink` is at least 5.1:1 on its own `-soft`, on `surface` and on `surface-raised` in both themes; the measured ratios are at the top of `style.css`.

## Legal templates

The privacy policy, terms and accessibility statement describe what the software does. They are not legal advice. Each operator should review them, fill in `EDULOG_OPERATOR_NAME`, `EDULOG_CONTACT_EMAIL` and `EDULOG_LEGAL_EFFECTIVE_DATE`, or point `EDULOG_PRIVACY_POLICY_URL` / `EDULOG_TERMS_URL` at their own policies. See `docs/deployment/environment.md`.

## Remaining files

Generated with `grep -rcE "(emerald|teal)-[0-9]" app/src --include=*.vue` on 2026-12-10: 105 files, 808 class uses. The number after each file is its count.

### components/classroom

- [x] `app/src/components/classroom/AttendanceCopyTemplateModal.vue` (2)
- [x] `app/src/components/classroom/ClassHeldCard.vue` (2)
- [x] `app/src/components/classroom/ClassroomManagementPanel.vue` (8)
- [x] `app/src/components/classroom/ClassroomRoleAssignmentsPanel.vue` (9)
- [x] `app/src/components/classroom/MakeupStudentModal.vue` (8)
- [x] `app/src/components/classroom/OccurrenceNavigatorCard.vue` (1)
- [x] `app/src/components/classroom/QuickAttendancePanel.vue` (10)
- [x] `app/src/components/classroom/SessionHeader.vue` (3)
- [x] `app/src/components/classroom/StudentFilterBar.vue` (2)
- [x] `app/src/components/classroom/StudentRosterPanel.vue` (13)
- [x] `app/src/components/classroom/TeacherAssignmentModal.vue` (11)
- [x] `app/src/components/classroom/TeacherAttendanceCard.vue` (5)
- [x] `app/src/components/classroom/TransferredOutStudents.vue` (1)

### components/copy-template

- [x] `app/src/components/copy-template/CopyTemplateEditorModal.vue` (16)

### components/enrollment

- [x] `app/src/components/enrollment/ClassTimeline.vue` (2)
- [x] `app/src/components/enrollment/EnrollStudentModal.vue` (7)
- [x] `app/src/components/enrollment/KodingCodeCheckModal.vue` (1)
- [x] `app/src/components/enrollment/PlacementBadge.vue` (1)
- [x] `app/src/components/enrollment/SingleLessonTransferHistoryModal.vue` (8)
- [x] `app/src/components/enrollment/TransferReportConflictModal.vue` (5)

### components/occurrence

- [x] `app/src/components/occurrence/OccurrenceCalendar.vue` (10)

### components/report

- [x] `app/src/components/report/ConflictModal.vue` (32)
- [x] `app/src/components/report/PanelOccurrenceBar.vue` (1)
- [x] `app/src/components/report/ReportAttendanceSection.vue` (1)
- [x] `app/src/components/report/ReportEditor.vue` (15)
- [x] `app/src/components/report/ReportLessonEntriesEditor.vue` (1)
- [x] `app/src/components/report/ReportReferencePanel.vue` (1)
- [x] `app/src/components/report/ReportTemplateManagerModal.vue` (2)
- [x] `app/src/components/report/ReportVersionHistoryModal.vue` (11)
- [x] `app/src/components/report/UnscheduledReportDialog.vue` (8)
- [x] `app/src/components/report/ai/AiGenerateSettings.vue` (11)
- [x] `app/src/components/report/ai/AiHistoryList.vue` (3)
- [x] `app/src/components/report/ai/AiNotice.vue` (2)
- [x] `app/src/components/report/ai/AiReportPanel.vue` (9)
- [x] `app/src/components/report/ai/AiResultView.vue` (8)
- [x] `app/src/components/report/ai/AiSectionCard.vue` (3)
- [x] `app/src/components/report/ai/AiSourcePicker.vue` (6)

### components/settings

- [x] `app/src/components/settings/AccountApprovalPanel.vue` (7)
- [x] `app/src/components/settings/AuditLogPanel.vue` (18)
- [x] `app/src/components/settings/DashboardScheduleModeEditor.vue` (3)
- [x] `app/src/components/settings/DashboardScheduleVisibilitySettings.vue` (1)
- [x] `app/src/components/settings/FactorChallenge.vue` (3)
- [x] `app/src/components/settings/IncompleteReportNotificationSettings.vue` (1)
- [x] `app/src/components/settings/LinkedIdentities.vue` (4)
- [x] `app/src/components/settings/LoginProviders.vue` (2)
- [x] `app/src/components/settings/OutboundOAuthClients.vue` (2)
- [x] `app/src/components/settings/PlatformTeachingRoleAssignmentsPanel.vue` (6)
- [x] `app/src/components/settings/RolePermissionEditor.vue` (6)
- [x] `app/src/components/settings/ScopedRolePolicyEditor.vue` (2)
- [x] `app/src/components/settings/SystemSettingsPanel.vue` (5)
- [x] `app/src/components/settings/WebExtensionIntegrations.vue` (2)
- [x] `app/src/components/settings/ai/AiAdminPanel.vue` (9)
- [x] `app/src/components/settings/ai/AiCredentialList.vue` (8)
- [x] `app/src/components/settings/ai/AiDeidentificationPanel.vue` (16)
- [x] `app/src/components/settings/ai/AiQuotaSettings.vue` (2)
- [x] `app/src/components/settings/ai/AiUsagePanel.vue` (4)
- [x] `app/src/components/settings/ai/ModelPicker.vue` (1)
- [x] `app/src/components/settings/ai/MyAiCredentials.vue` (3)
- [x] `app/src/components/settings/security/AuthMethodRow.vue` (2)
- [x] `app/src/components/settings/security/EnrollFactorDialog.vue` (4)
- [x] `app/src/components/settings/security/ProviderIcon.vue` (1)
- [x] `app/src/components/settings/security/RecoveryCodesPanel.vue` (1)

### components/student

- [x] `app/src/components/student/StudentContacts.vue` (21)
- [x] `app/src/components/student/StudentCredentials.vue` (17)
- [x] `app/src/components/student/StudentEnrollments.vue` (14)
- [x] `app/src/components/student/StudentMainDetails.vue` (11)
- [x] `app/src/components/student/StudentSchools.vue` (22)
- [x] `app/src/components/student/StudentSuspensions.vue` (18)

### components/teacher

- [x] `app/src/components/teacher/TeacherAccountLinkDialog.vue` (2)
- [x] `app/src/components/teacher/TeacherAssignmentsSection.vue` (5)
- [x] `app/src/components/teacher/TeacherDetailPane.vue` (10)
- [x] `app/src/components/teacher/TeacherFormDialog.vue` (13)
- [x] `app/src/components/teacher/TeacherListTable.vue` (12)

### components/ui

- [x] `app/src/components/ui/AppDialog.vue` (1)
- [x] `app/src/components/ui/BaseCalendar.vue` (7)
- [x] `app/src/components/ui/BaseDatePicker.vue` (3)
- [x] `app/src/components/ui/BaseDropdown.vue` (5)
- [x] `app/src/components/ui/BasePageHeader.vue` (3)
- [x] `app/src/components/ui/CapacityProgressBar.vue` (5)
- [x] `app/src/components/ui/ConfirmModal.vue` (2)
- [x] `app/src/components/ui/Pagination.vue` (2)
- [x] `app/src/components/ui/RatingInput.vue` (3)
- [x] `app/src/components/ui/RealtimeStatusBadge.vue` (4)
- [x] `app/src/components/ui/SearchableSelect.vue` (5)
- [x] `app/src/components/ui/ToggleSwitch.vue` (2)

### layouts

- [x] `app/src/layouts/MainLayout.vue` (32)

### views

- [x] `app/src/views/AboutView.vue` (2)
- [x] `app/src/views/AccountDisabledView.vue` (1)
- [x] `app/src/views/AccountPendingView.vue` (1)
- [x] `app/src/views/ChangelogView.vue` (5)
- [x] `app/src/views/ClassroomManagementView.vue` (42)
- [x] `app/src/views/CourseManagementView.vue` (26)
- [x] `app/src/views/ForgotPasswordView.vue` (6)
- [x] `app/src/views/GlobalIncompleteReportsView.vue` (27)
- [x] `app/src/views/HolidayManagementView.vue` (33)
- [x] `app/src/views/HomeView.vue` (17)
- [x] `app/src/views/OutboundOAuthConsentView.vue` (2)
- [x] `app/src/views/SessionDetailsView.vue` (9)
- [x] `app/src/views/SetPasswordView.vue` (5)
- [x] `app/src/views/SettingsView.vue` (10)
- [x] `app/src/views/StudentAllReportsView.vue` (6)
- [x] `app/src/views/StudentManagementView.vue` (15)
- [x] `app/src/views/StudentProfileView.vue` (3)
- [x] `app/src/views/StudentReportsView.vue` (20)
- [x] `app/src/views/TeacherManagementView.vue` (7)
