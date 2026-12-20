// Accessibility gate for the web app. Serves the built `app/dist`, answers
// every `/api/` request with synthetic data, and:
//   1. runs axe (WCAG 2.x A/AA) on each route in light and dark color schemes
//      and compares the violations with `app-a11y-baseline.json`: a new rule or
//      more affected nodes fails, and so does a drop that was not written back,
//      so the baseline only ever shrinks;
//      In dark it also counts large boxes still painted light (axe cannot see
//      them); A11Y_DETAILS=light-surface-in-dark lists them;
//   2. checks modal keyboard behaviour on a fixture: named dialog, focus kept
//      inside on Tab, Escape closes, focus returns to the opener.
// Usage: npm run build --prefix app && node scripts/release/app-a11y-browser.mjs [--update-baseline]
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { extname, join, relative, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'
import { AxeBuilder } from '@axe-core/playwright'
import { build } from '../../app/node_modules/vite/dist/node/index.js'
import vue from '../../app/node_modules/@vitejs/plugin-vue/dist/index.mjs'

const updateBaseline = process.argv.includes('--update-baseline')
// Optional: --screenshots=<dir> saves each open fixture dialog for visual review.
const screenshotDir = process.argv.find(arg => arg.startsWith('--screenshots='))?.slice('--screenshots='.length)
const appRoot = fileURLToPath(new URL('../../app/', import.meta.url))
const dist = join(appRoot, 'dist')
const baselinePath = fileURLToPath(new URL('./app-a11y-baseline.json', import.meta.url))
assert.ok(existsSync(join(dist, 'index.html')), 'Build the app first: npm run build --prefix app')

const STUDENT = '11111111-1111-4111-8111-111111111111'
const ENROLLMENT = '22222222-2222-4222-8222-222222222222'
const SESSION = '33333333-3333-4333-8333-333333333333'
const publicRoutes = ['/', '/privacy', '/terms', '/accessibility', '/login', '/forgot-password', '/account-disabled', '/no-such-page']
const appRoutes = [
  '/dashboard', '/dashboard/courses', '/dashboard/students', '/dashboard/classrooms',
  `/dashboard/classrooms/session/${SESSION}`, `/dashboard/student/${STUDENT}`, `/dashboard/student/${STUDENT}/reports`,
  `/dashboard/reports/${ENROLLMENT}`, '/dashboard/reports/incomplete', '/dashboard/holidays', '/dashboard/teachers',
  '/dashboard/settings', '/dashboard/tutorials', '/dashboard/about', '/dashboard/about/changelog',
]
const schemes = ['light', 'dark']
const user = { id: '44444444-4444-4444-8444-444444444444', email: 'teacher@example.test', account_status: 'active', display_name: 'Test Teacher' }

// Known dialogs that do not yet meet the keyboard contract. Phase 1 of the
// UI plan removes entries as each component moves to AppDialog; an entry that
// starts passing fails the run until it is removed here.
const knownDialogFailures = new Set()

const dialogFixture = `
import { createApp, h, ref } from 'vue'
import { createPinia } from 'pinia'
import i18n from '/src/i18n.ts'
import '/src/style.css'
import AppDialog from '/src/components/ui/AppDialog.vue'
import ConfirmModal from '/src/components/ui/ConfirmModal.vue'
import SearchableSelect from '/src/components/ui/SearchableSelect.vue'
import BaseDropdown from '/src/components/ui/BaseDropdown.vue'
import BaseDatePicker from '/src/components/ui/BaseDatePicker.vue'
import EnrollStudentModal from '/src/components/enrollment/EnrollStudentModal.vue'
import ActivateTrialModal from '/src/components/enrollment/ActivateTrialModal.vue'
import TransferModal from '/src/components/enrollment/TransferModal.vue'
import { createRouter, createMemoryHistory } from 'vue-router'
import MakeupStudentModal from '/src/components/classroom/MakeupStudentModal.vue'
import TeacherAssignmentModal from '/src/components/classroom/TeacherAssignmentModal.vue'
import SingleLessonTransferHistoryModal from '/src/components/enrollment/SingleLessonTransferHistoryModal.vue'
import ReportVersionHistoryModal from '/src/components/report/ReportVersionHistoryModal.vue'
import StudentSuspensions from '/src/components/student/StudentSuspensions.vue'
import TeacherAccountLinkDialog from '/src/components/teacher/TeacherAccountLinkDialog.vue'
import ClassroomManagementPanel from '/src/components/classroom/ClassroomManagementPanel.vue'
import TutorialOverlay from '/src/tutorial/components/TutorialOverlay.vue'
import ReportReferencePanel from '/src/components/report/ReportReferencePanel.vue'
import AiReportPanel from '/src/components/report/ai/AiReportPanel.vue'
import ToastHost from '/src/components/ui/ToastHost.vue'
import { showToast } from '/src/services/feedback/toasts.ts'
const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/:pathMatch(.*)*', name: 'classrooms', component: { render: () => null } }] })
const selectValue = ref(''), dropdownValue = ref(''), dateValue = ref('2026-11-02')
const menuFields = () => [
  h(SearchableSelect, { ariaLabel: 'Searchable field', modelValue: selectValue.value, options: [{ label: 'Alpha option', value: 'a' }, { label: 'Beta option', value: 'b' }], 'onUpdate:modelValue': value => { selectValue.value = value } }),
  h(BaseDropdown, { ariaLabel: 'Dropdown field', modelValue: dropdownValue.value, options: [{ label: 'First choice', value: 1 }, { label: 'Second choice', value: 2 }], 'onUpdate:modelValue': value => { dropdownValue.value = value } }),
  h(BaseDatePicker, { id: 'date-field', modelValue: dateValue.value, 'onUpdate:modelValue': value => { dateValue.value = value } }),
]
const dialogs = {
  EnrollStudentModal: (open, close) => h(EnrollStudentModal, { isOpen: open, studentId: 'student-1', onClose: close }),
  ActivateTrialModal: (open, close) => h(ActivateTrialModal, { isOpen: open, studentId: 'student-1', fromEnrollmentId: 'enrollment-1', onClose: close }),
  TransferModal: (open, close) => h(TransferModal, { isOpen: open, studentId: 'student-1', fromEnrollmentId: 'enrollment-1', onClose: close }),
  MakeupStudentModal: (open, close) => open ? h(MakeupStudentModal, { search: '', studentId: null, enrollmentId: null, joinDate: '2026-11-02', submitError: '', busy: false, studentOptions: [], enrollmentOptions: [], selectedEnrollment: null, onClose: close }) : null,
  TeacherAssignmentModal: (open, close) => h(TeacherAssignmentModal, { open, sessionId: 'session-1', dateLabel: '2026-11-02', searchQuery: '', assignments: [{ id: 'teacher-1', name: 'Teacher One', effective_from: '2026-11-01', effective_to: null }], teachers: [{ id: 'teacher-2', name: 'Teacher Two', email: 'two@example.test' }], onClose: close }),
  SingleLessonTransferHistoryModal: (open, close) => h(SingleLessonTransferHistoryModal, { isOpen: open, enrollmentId: 'enrollment-1', 'onUpdate:isOpen': value => { if (!value) close() } }),
  ReportVersionHistoryModal: (open, close) => h(ReportVersionHistoryModal, { isOpen: open, reportId: 'report-1', currentVersion: 1, 'onUpdate:isOpen': value => { if (!value) close() } }),
  StudentSuspensions: (open, close) => open ? h(StudentSuspensions, { enrollmentId: 'enrollment-1', onClose: close }) : null,
  TeacherAccountLinkDialog: (open, close) => open ? h(TeacherAccountLinkDialog, { teacherId: 'teacher-1', onClose: close }) : null,
  ClassroomManagementPanel: (open, close) => open ? h(ClassroomManagementPanel, { room: { name: 'Room A' }, roomId: null, sessions: [], roles: [], policies: [], roomSelections: {}, schedulePolicies: {}, roomScheduleSelections: {}, onClose: close }) : null,
  TutorialInDialog: (open, close) => open ? [
    h(AppDialog, { open, title: 'Tutorial target in a dialog', onClose: close }, () => h('form', { 'data-tour': 'students.create-form' }, [h('input', { id: 'tutorial-field', 'aria-label': 'Tutorial field' })])),
    h(TutorialOverlay),
  ] : null,
  ReportReferencePanel: (open, close) => h(ReportReferencePanel, { show: open, studentId: 'student-1', onClose: close }),
  AiReportPanel: (open, close) => h(AiReportPanel, { show: open, reportId: 'report-1', onClose: close }),
  TutorialInAiPanel: (open, close) => open ? [h(AiReportPanel, { show: open, reportId: 'report-1', onClose: close }), h(TutorialOverlay)] : null,
  ToastInDialog: (open, close) => open ? h(AppDialog, { open, title: 'Dialog with a toast', onClose: close, onVnodeMounted: () => setTimeout(() => {
    showToast('success', 'Saved the room', false)
    showToast('error', { title: 'Could not save', message: 'The network is offline.', hint: 'Try again when you are back online.', code: 'NETWORK · req-1' }, false)
  }) }, () => h('input', { 'aria-label': 'Field in the dialog' })) : null,
  MenusInDialog: (open, close) => h(AppDialog, { open, title: 'Menus in a dialog', onClose: close }, () => menuFields()),
  AppDialog: (open, close) => h(AppDialog, { open, title: 'App dialog', onClose: close }, () => [h('input', { 'aria-label': 'Field' }), h('button', { onClick: close }, 'Done')]),
  ConfirmModal: (open, close) => h(ConfirmModal, { isOpen: open, title: 'Confirm dialog', message: 'Are you sure?', onClose: close, onConfirm: close }),
}
createApp({
  setup() {
    const openName = ref(null)
    return () => h('main', [
      h('h1', 'Dialog fixture'),
      h('a', { href: '#behind' }, 'Link behind the dialog'),
      ...Object.keys(dialogs).map(name => h('button', { 'data-opener': name, onClick: () => { openName.value = name } }, 'Open ' + name)),
      ...Object.entries(dialogs).map(([name, render]) => render(openName.value === name, () => { openName.value = null })),
      h(ToastHost),
    ])
  },
}).use(createPinia()).use(i18n).use(router).mount('#app')
`
const fixtureId = join(appRoot, 'a11y-dialog-fixture.js').replaceAll('\\', '/')
const fixtureBundle = await build({
  root: appRoot,
  configFile: false,
  logLevel: 'error',
  resolve: { alias: { '@': join(appRoot, 'src') } },
  define: { __APP_VERSION__: JSON.stringify('a11y-fixture') },
  build: { write: false, rollupOptions: { input: fixtureId } },
  plugins: [vue(), { name: 'a11y-dialog-fixture', enforce: 'pre', resolveId: id => id === fixtureId ? fixtureId : undefined, load: id => id === fixtureId ? dialogFixture : undefined }],
})
const fixtureAssets = new Map(fixtureBundle.output.map(asset => [`/__fixture/${asset.fileName}`, asset]))
const fixtureEntry = fixtureBundle.output.find(asset => asset.type === 'chunk' && asset.isEntry)
const fixtureStyles = fixtureBundle.output.filter(asset => asset.fileName.endsWith('.css')).map(asset => `<link rel="stylesheet" href="/__fixture/${asset.fileName}">`).join('')

const distFiles = new Map(readdirSync(dist, { recursive: true, withFileTypes: true })
  .filter(entry => entry.isFile())
  .map(entry => {
    const file = join(entry.parentPath, entry.name)
    const url = '/' + relative(dist, file).split(sep).join('/')
    return [url, [url, readFileSync(file)]]
  }))
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.woff2': 'font/woff2', '.txt': 'text/plain', '.xml': 'application/xml' }
const server = createServer((req, res) => {
  const path = decodeURIComponent(new URL(req.url, 'http://localhost').pathname)
  if (path === '/__fixture/') {
    res.writeHead(200, { 'content-type': 'text/html' })
    res.end(`<!doctype html><html lang="en" data-theme="auto"><title>Dialog fixture</title>${fixtureStyles}<div id="app"></div><script type="module" src="/__fixture/${fixtureEntry.fileName}"></script>`)
    return
  }
  const asset = fixtureAssets.get(path)
  if (asset) {
    res.writeHead(200, { 'content-type': asset.type === 'chunk' ? 'text/javascript' : 'text/css' })
    res.end(asset.type === 'chunk' ? asset.code : asset.source)
    return
  }
  // No service worker: a cached shell would hide route changes between runs.
  if (path === '/sw.js') { res.writeHead(404).end(); return }
  // Only files listed from dist at startup are served; any other path gets the SPA shell.
  const [name, body] = distFiles.get(path) ?? ['/index.html', distFiles.get('/index.html')[1]]
  res.writeHead(200, { 'content-type': types[extname(name)] ?? 'application/octet-stream' })
  res.end(body)
})
server.listen(0, '127.0.0.1')
await once(server, 'listening')
const origin = `http://127.0.0.1:${server.address().port}`

const aiBootstrap = {
  enabled: true, notice: { version: 1, acknowledged: false }, default_model_row_id: 'm1',
  sources: [{ model_row_id: 'm1', model_id: 'model', display_name: 'Model', provider: 'anthropic', credential_scope: 'site', credential_label: 'School', quota_weight: 1, is_default: true }],
  quota: { remaining: 3, periodic: null, one_time: { total: 3, used: 0, remaining: 3 } },
  warnings: [], kept_suggestions: [], latest: null, preferences: {},
}

function mockApi(page, signedIn) {
  return page.route(url => url.pathname.startsWith('/api/'), route => {
    const path = new URL(route.request().url()).pathname
    if (path === '/api/auth/me' || path === '/api/auth/refresh') {
      return signedIn
        ? route.fulfill({ json: { data: user, meta: { session: { idle_timeout_seconds: 28800 } } } })
        : route.fulfill({ status: 401, json: { error: { code: 'AUTH_REQUIRED', message: 'Sign in required' } } })
    }
    if (path === '/api/auth/csrf') return route.fulfill({ json: { data: { token: 'a11y' } } })
    if (path === '/api/auth/providers') return route.fulfill({ json: { data: { providers: [] } } })
    // The AI report panel before the first-use notice is acknowledged.
    if (path === '/api/ai/report-assist/reports/report-1') return route.fulfill({ json: { data: aiBootstrap } })
    // An unreadable capability summary lets every page render, so each route is scanned.
    if (path === '/api/pages/me/capabilities') return route.fulfill({ status: 503, json: { error: { code: 'UNAVAILABLE', message: 'Synthetic' } } })
    return route.fulfill({ json: { data: [], meta: { total: 0 } } })
  })
}

/**
 * axe measures contrast, so a white panel with dark text passes on a dark page.
 * In dark mode, list large visible boxes that are still painted light. Images,
 * canvases and anything marked data-light-surface (a QR code, a paper preview)
 * are exempt on purpose.
 */
function findLightSurfaces(page) {
  return page.evaluate(() => {
    const area = innerWidth * innerHeight, found = []
    const channel = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4 }
    for (const el of document.body.querySelectorAll('*')) {
      if (el.closest('img, canvas, video, svg, [data-light-surface]')) continue
      const rect = el.getBoundingClientRect()
      if (rect.width * rect.height < area * 0.04) continue
      const style = getComputedStyle(el)
      if (style.visibility === 'hidden' || style.display === 'none') continue
      const match = style.backgroundColor.match(/rgba?\(([^)]+)\)/)
      if (!match) continue
      const [r, g, b, a = 1] = match[1].split(/[ ,/]+/).filter(Boolean).map(Number)
      if (a < 0.5) continue
      if (0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b) > 0.6) {
        found.push(el.tagName.toLowerCase() + (el.id ? '#' + el.id : '') + '.' + [...el.classList].slice(0, 3).join('.') + ' ' + style.backgroundColor)
      }
    }
    return found
  })
}

async function scan(browser, route, scheme, signedIn) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, colorScheme: scheme, locale: 'zh-TW', serviceWorkers: 'block' })
  const page = await context.newPage()
  await mockApi(page, signedIn)
  try {
    await page.goto(origin + route, { waitUntil: 'networkidle' })
    await page.waitForTimeout(300)
    // A redirect (to /login or the dashboard) would scan the wrong page.
    assert.equal(new URL(page.url()).pathname, route, `${route} redirected to ${page.url()}`)
    const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze()
    // A11Y_DETAILS=button-name,link-name prints where those rules fail, to find what to fix.
    const details = (process.env.A11Y_DETAILS ?? '').split(',').filter(Boolean)
    for (const violation of violations.filter(v => details.includes(v.id))) {
      for (const node of violation.nodes) console.log(`${route} ${violation.id}: ${node.target.join(' ')} ${node.html.slice(0, 160)}`)
    }
    const result = Object.fromEntries(violations.map(v => [`${v.id} (${v.impact})`, v.nodes.length]).sort())
    if (scheme === 'dark') {
      const light = await findLightSurfaces(page)
      if (light.length) {
        result['light-surface-in-dark (check)'] = light.length
        if (details.includes('light-surface-in-dark')) for (const line of light) console.log(`${route} light-surface-in-dark: ${line}`)
      }
    }
    return result
  } finally {
    await context.close()
  }
}

/** Dialogs opened from a real (mocked) page rather than the fixture: route and the button that opens it. */
const pageDialogs = {
  StudentsPageAddDialog: { path: '/dashboard/students', opener: '[data-tour="students.create"]' },
  HolidaysPageAddDialog: { path: '/dashboard/holidays', opener: '[data-tour="holidays.add"]' },
  LanguagePicker: { path: '/dashboard/about', opener: '#app-sidebar button[aria-haspopup="dialog"]' },
}

/** The same fixtures, opened in dark: the dialogs hold real components with sample data, which the empty mocked routes do not. */
async function scanDialogInDark(browser, name) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, colorScheme: 'dark', locale: 'zh-TW', serviceWorkers: 'block' })
  const page = await context.newPage()
  try {
    await mockApi(page, true)
    const onPage = pageDialogs[name]
    await page.goto(origin + (onPage?.path ?? '/__fixture/'), onPage ? { waitUntil: 'networkidle' } : undefined)
    await page.locator(onPage?.opener ?? `[data-opener="${name}"]`).first().click()
    await page.waitForTimeout(250)
    if (screenshotDir) await page.screenshot({ path: join(screenshotDir, `${name}-dark.png`) })
    const light = await findLightSurfaces(page)
    if (((process.env.A11Y_DETAILS ?? '').split(',')).includes('light-surface-in-dark')) for (const line of light) console.log(`dialog ${name} light-surface-in-dark: ${line}`)
    return light.length ? { 'light-surface-in-dark (check)': light.length } : {}
  } finally {
    await context.close()
  }
}

async function checkDialog(browser, name) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, locale: 'zh-TW', serviceWorkers: 'block' })
  const page = await context.newPage()
  try {
    await mockApi(page, true)
    const onPage = pageDialogs[name]
    await page.goto(origin + (onPage?.path ?? '/__fixture/'), onPage ? { waitUntil: 'networkidle' } : undefined)
    const opener = page.locator(onPage?.opener ?? `[data-opener="${name}"]`).first()
    await opener.click()
    const dialog = page.getByRole('dialog')
    assert.ok(await dialog.count() === 1 && await dialog.isVisible(), 'no visible element with role="dialog"')
    const label = await dialog.evaluate(el => el.getAttribute('aria-label') || document.getElementById(el.getAttribute('aria-labelledby') ?? '')?.textContent?.trim() || '')
    assert.ok(label, 'dialog has no accessible name')
    await page.waitForTimeout(250) // let the opening animation finish before measuring contrast
    if (screenshotDir) await page.screenshot({ path: join(screenshotDir, `${name}.png`) })
    const { violations } = await new AxeBuilder({ page }).include('dialog').withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze()
    assert.deepEqual(violations.map(v => `${v.id}: ${v.nodes.map(n => `${n.target.join(' ')} (${n.failureSummary})`).join(', ')}`), [], 'axe violations inside the open dialog')
    for (let step = 0; step < 8; step += 1) {
      await page.keyboard.press('Tab')
      // Chromium briefly focuses the document between the last element and the browser UI.
      const inside = await dialog.evaluate(el => el.contains(document.activeElement) || document.activeElement === document.body)
      assert.ok(inside, `Tab ${step + 1} moved focus behind the dialog`)
    }
    await page.keyboard.press('Escape')
    assert.equal(await dialog.count(), 0, 'Escape did not close the dialog')
    assert.ok(await opener.evaluate(el => el === document.activeElement), 'focus did not return to the opener')
  } finally {
    await context.close()
  }
}

// Menus inside a modal dialog must render above it, take clicks (the page
// outside a modal is inert) and close on Escape without closing the dialog.
async function checkMenusInDialog(browser) {
  const context = await browser.newContext()
  const page = await context.newPage()
  page.setDefaultTimeout(5000)
  try {
    await mockApi(page, true)
    await page.goto(origin + '/__fixture/')
    await page.locator('[data-opener="MenusInDialog"]').click()
    const dialog = page.getByRole('dialog')

    const searchable = dialog.getByRole('button', { name: 'Searchable field' })
    await searchable.click()
    await page.getByRole('option', { name: 'Beta option' }).click()
    assert.match(await searchable.innerText(), /Beta option/, 'SearchableSelect option inside the dialog could not be chosen')
    await searchable.click()
    await page.keyboard.press('Escape')
    assert.equal(await page.getByRole('listbox').count(), 0, 'Escape did not close the SearchableSelect menu')
    assert.ok(await dialog.isVisible(), 'Escape in SearchableSelect closed the dialog')

    const dropdown = dialog.getByRole('button', { name: 'Dropdown field' })
    await dropdown.click()
    await page.getByText('Second choice').click()
    assert.match(await dropdown.innerText(), /Second choice/, 'BaseDropdown option inside the dialog could not be chosen')
    await dropdown.click()
    await page.keyboard.press('Escape')
    await page.getByText('First choice').waitFor({ state: 'detached' }).catch(() => assert.fail('Escape did not close the BaseDropdown menu'))
    assert.ok(await dialog.isVisible(), 'Escape in BaseDropdown closed the dialog')

    await dialog.locator('#date-field').click()
    const menu = page.locator('.top-layer-menu')
    assert.ok(await menu.isVisible(), 'BaseDatePicker calendar did not open')
    await page.waitForTimeout(300) // opening transition
    const box = await menu.evaluate(el => { const r = el.getBoundingClientRect(); return { top: r.top, bottom: r.bottom, x: r.x + r.width / 2, y: r.y + r.height / 2 } })
    assert.ok(box.top >= 0 && box.bottom <= 720, `BaseDatePicker calendar runs off the viewport (${Math.round(box.top)}–${Math.round(box.bottom)})`)
    assert.ok(await menu.evaluate((el, { x, y }) => document.elementFromPoint(x, y)?.closest('.top-layer-menu') === el, box), 'BaseDatePicker calendar is covered by the dialog')
    await page.keyboard.press('Escape')
    await menu.waitFor({ state: 'detached' }).catch(() => assert.fail('Escape did not close the BaseDatePicker calendar'))
    assert.ok(await dialog.isVisible(), 'Escape in BaseDatePicker closed the dialog')
    if (screenshotDir) {
      await dialog.getByRole('button', { name: 'Searchable field' }).click()
      await page.screenshot({ path: join(screenshotDir, 'MenusInDialog-open.png') })
    }
  } finally {
    await context.close()
  }
}

/** Choosing English in the language picker updates the page language and title without a reload. */
async function checkLanguageSwitch(browser) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, locale: 'zh-TW', serviceWorkers: 'block' })
  const page = await context.newPage()
  page.setDefaultTimeout(5000)
  try {
    await mockApi(page, true)
    await page.goto(origin + '/dashboard/about', { waitUntil: 'networkidle' })
    assert.equal(await page.evaluate(() => document.documentElement.lang), 'zh-TW', 'the page did not start in Chinese')
    const before = await page.title()
    await page.locator('#app-sidebar button[aria-haspopup="dialog"]').click()
    await page.getByRole('dialog').getByRole('radio', { name: /English/ }).click()
    await page.waitForFunction(() => document.documentElement.lang === 'en').catch(() => assert.fail('<html lang> did not change to en'))
    const after = await page.title()
    assert.notEqual(after, before, 'the page title did not follow the language')
    assert.ok(/[A-Za-z]/.test(after) && !/[\u4e00-\u9fff]/.test(after), `the title is not in English: ${after}`)
  } finally {
    await context.close()
  }
}

/**
 * The theme choice beats the operating system. A pinned theme is on <html> before
 * the app starts (public/theme-init.js), and the header button steps through
 * light, dark and auto, repainting each time.
 */
async function checkThemeSwitch(browser) {
  const surface = { light: 'rgb(247, 250, 249)', dark: 'rgb(11, 22, 21)' }
  const read = page => page.evaluate(() => {
    const root = document.documentElement, style = getComputedStyle(root)
    return { theme: root.dataset.theme, background: style.backgroundColor, scheme: document.querySelector('meta[name="color-scheme"]').content }
  })
  for (const { system, stored, theme, paint } of [
    { system: 'light', stored: 'dark', theme: 'dark', paint: 'dark' },
    { system: 'dark', stored: 'light', theme: 'light', paint: 'light' },
    { system: 'dark', stored: null, theme: 'auto', paint: 'dark' },
    { system: 'light', stored: 'sepia', theme: 'auto', paint: 'light' },
  ]) {
    const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, colorScheme: system, locale: 'zh-TW', serviceWorkers: 'block' })
    try {
      if (stored) await context.addInitScript(value => localStorage.setItem('theme', value), stored)
      const page = await context.newPage()
      await mockApi(page, false)
      await page.goto(origin + '/', { waitUntil: 'networkidle' })
      const state = await read(page)
      assert.equal(state.theme, theme, `stored ${stored}, system ${system}: <html data-theme>`)
      assert.equal(state.background, surface[paint], `stored ${stored}, system ${system}: page colour`)
    } finally { await context.close() }
  }

  const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, colorScheme: 'light', locale: 'zh-TW', serviceWorkers: 'block' })
  try {
    const page = await context.newPage()
    page.setDefaultTimeout(5000)
    await mockApi(page, false)
    await page.goto(origin + '/', { waitUntil: 'networkidle' })
    for (const { label, theme, paint, scheme } of [
      { label: '主題: 亮色', theme: 'light', paint: 'light', scheme: 'light' },
      { label: '主題: 暗色', theme: 'dark', paint: 'dark', scheme: 'dark' },
      { label: '主題: 自動', theme: 'auto', paint: 'light', scheme: 'light dark' },
    ]) {
      await page.getByRole('button', { name: /^主題/ }).click()
      await page.getByRole('button', { name: label }).waitFor()
      const state = await read(page)
      assert.equal(state.theme, theme, `after choosing ${theme}: <html data-theme>`)
      assert.equal(state.background, surface[paint], `after choosing ${theme}: page colour`)
      assert.equal(state.scheme, scheme, `after choosing ${theme}: color-scheme meta`)
    }
  } finally { await context.close() }
}

/**
 * On a phone the sidebar is a drawer: closed, its links are out of the Tab
 * order; open, focus moves into it, stays there, and Escape closes it and
 * returns focus to the menu button.
 */
async function checkMobileDrawer(browser) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'zh-TW', serviceWorkers: 'block' })
  const page = await context.newPage()
  page.setDefaultTimeout(5000)
  try {
    await mockApi(page, true)
    await page.goto(origin + '/dashboard/about', { waitUntil: 'networkidle' })
    const inSidebar = () => page.evaluate(() => !!document.activeElement?.closest('#app-sidebar'))
    for (let step = 0; step < 12; step += 1) {
      await page.keyboard.press('Tab')
      assert.ok(!(await inSidebar()), `Tab ${step + 1} reached a link in the closed drawer`)
    }
    const menuButton = page.getByRole('button', { name: '開啟選單' })
    await menuButton.click()
    const drawer = page.getByRole('dialog', { name: '選單' })
    await drawer.waitFor({ state: 'visible' })
    assert.ok(await drawer.getByRole('button', { name: '關閉選單' }).evaluate(el => el === document.activeElement), 'focus did not move into the open drawer')
    const { violations } = await new AxeBuilder({ page }).include('#app-sidebar').withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze()
    assert.deepEqual(violations.map(v => `${v.id}: ${v.nodes.map(n => n.target.join(' ')).join(', ')}`), [], 'axe violations in the open drawer')
    if (screenshotDir) await page.screenshot({ path: join(screenshotDir, 'MobileDrawer.png') })
    for (let step = 0; step < 20; step += 1) {
      await page.keyboard.press('Tab')
      const inside = await page.evaluate(() => !!document.activeElement?.closest('#app-sidebar') || document.activeElement === document.body)
      assert.ok(inside, `Tab ${step + 1} left the open drawer for ${await page.evaluate(() => document.activeElement?.outerHTML.slice(0, 200))}`)
    }
    await page.keyboard.press('Escape')
    await drawer.waitFor({ state: 'detached' }).catch(() => assert.fail('Escape did not close the drawer'))
    assert.ok(await menuButton.evaluate(el => el === document.activeElement), 'focus did not return to the menu button')
  } finally {
    await context.close()
  }
}

/** A toast raised while a modal dialog is open must be inside that dialog: readable, announced and closable. */
async function checkToastInDialog(browser) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, locale: 'zh-TW' })
  const page = await context.newPage()
  page.setDefaultTimeout(5000)
  try {
    await mockApi(page, true)
    await page.goto(origin + '/__fixture/')
    await page.locator('[data-opener="ToastInDialog"]').click()
    const region = page.getByRole('region', { name: '通知' })
    await region.getByText('Could not save').waitFor({ state: 'visible' })
    assert.ok(await region.evaluate(el => !!el.closest('dialog[open]')), 'the toast region did not move into the open dialog')
    // Scan once the toasts have faded in: mid-transition opacity reads as low contrast.
    // Vue starts the enter transition a frame after insertion, so waiting for running
    // animations alone can return before any has begun. Wait for the end state instead.
    await page.waitForFunction(
      el => !el.querySelector('.toast-enter-from, .toast-enter-active') && [...el.querySelectorAll('li')].every(li => getComputedStyle(li).opacity === '1'),
      await region.elementHandle(),
      { timeout: 3000 }
    ).catch(() => assert.fail('the toasts did not finish fading in'))
    const { violations } = await new AxeBuilder({ page }).include('[role="region"]').withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze()
    assert.deepEqual(violations.map(v => `${v.id}: ${v.nodes.map(n => n.target.join(' ')).join(', ')}`), [], 'axe violations in the toast region')
    if (screenshotDir) await page.screenshot({ path: join(screenshotDir, 'ToastInDialog.png') })
    const close = region.getByRole('button', { name: '關閉通知' })
    await close.first().click({ timeout: 2000 }).catch(() => assert.fail('a toast inside the dialog cannot be closed'))
    await region.getByText('Could not save').waitFor({ state: 'detached', timeout: 2000 }).catch(() => assert.fail('closing a toast did not remove it'))
    // Focus moves to the next toast's close button, not out of the dialog.
    assert.ok(await close.first().evaluate(el => el === document.activeElement), 'focus did not move to the next toast')
    await page.keyboard.press('Escape')
    assert.equal(await page.locator('dialog[open]').count(), 0, 'Escape did not close the dialog')
    await region.waitFor({ state: 'attached' })
    assert.ok(await region.evaluate(el => el.parentElement === document.body), 'the toast region did not return to the page when the dialog closed')
  } finally {
    await context.close()
  }
}

/**
 * A tutorial step that points inside a modal dialog must stay usable: outside the
 * dialog everything is inert. Opens the fixture at a lesson step, checks that the
 * card moved into the dialog and that "go to the target" focuses the target, then
 * hands the page to `verify`.
 */
async function checkTutorialStepInDialog(browser, { opener, lessonId, step, target, verify }) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, locale: 'zh-TW' })
  const page = await context.newPage()
  page.setDefaultTimeout(5000)
  try {
    await mockApi(page, true)
    await page.goto(origin + '/__fixture/')
    await page.evaluate(state => sessionStorage.setItem('edulog.tutorial', JSON.stringify(state)), { lessonId, step, returnTo: '/' })
    await page.locator(`[data-opener="${opener}"]`).click()
    const card = page.getByTestId('tutorial-card')
    await card.waitFor({ state: 'visible' })
    assert.ok(await card.evaluate(el => !!el.closest('dialog[open]')), `${opener}: the tutorial card was not moved into the open dialog`)
    const targetElement = page.locator(target)
    await card.locator('.tutorial-button--secondary').last().click({ timeout: 2000 }).catch(() => assert.fail(`${opener}: the tutorial card does not accept clicks above the dialog`))
    assert.ok(await targetElement.evaluate(el => el === document.activeElement), `${opener}: the tutorial card did not respond to a click above the dialog`)
    await verify(targetElement)
    if (screenshotDir) await page.screenshot({ path: join(screenshotDir, `${opener}.png`) })
  } finally {
    await context.close()
  }
}

const checkTutorialInDialog = browser => checkTutorialStepInDialog(browser, {
  opener: 'TutorialInDialog', lessonId: 'students.directory', step: 2, target: '#tutorial-field',
  async verify(field) {
    await field.fill('typed', { timeout: 2000 }).catch(() => assert.fail('the highlighted field inside the dialog cannot be used'))
    assert.equal(await field.inputValue(), 'typed')
  },
})

// The AI report lesson points into the AI drawer, also a modal dialog.
const checkTutorialInAiPanel = browser => checkTutorialStepInDialog(browser, {
  opener: 'TutorialInAiPanel', lessonId: 'teaching.report-ai', step: 2, target: '[data-tour="ai.acknowledge"]',
  async verify(button) {
    // A trial click fails if the target is inert or something covers it.
    await button.click({ trial: true, timeout: 2000 }).catch(() => assert.fail('the highlighted button in the AI drawer cannot be clicked'))
  },
})

const dialogNames = ['AppDialog', 'ConfirmModal', 'MenusInDialog', 'EnrollStudentModal', 'ActivateTrialModal', 'TransferModal', 'MakeupStudentModal', 'TeacherAssignmentModal', 'SingleLessonTransferHistoryModal', 'ReportVersionHistoryModal', 'StudentSuspensions', 'TeacherAccountLinkDialog', 'ClassroomManagementPanel', 'ReportReferencePanel', 'AiReportPanel']
const browser = await chromium.launch()
const failures = []
try {
  const results = {}
  for (const [routes, signedIn] of [[publicRoutes, false], [appRoutes, true]]) {
    for (const route of routes) {
      for (const scheme of schemes) {
        results[`${route} [${scheme}]`] = await scan(browser, route, scheme, signedIn)
        console.log(`axe ${route} [${scheme}]: ${Object.keys(results[`${route} [${scheme}]`]).length} rule(s)`)
      }
    }
  }
  for (const name of [...dialogNames, ...Object.keys(pageDialogs)]) {
    try { results[`dialog ${name} [dark]`] = await scanDialogInDark(browser, name) } catch (error) { failures.push(`dialog ${name} in dark: ${error.message}`) }
  }
  if (updateBaseline) {
    writeFileSync(baselinePath, JSON.stringify(results, null, 2) + '\n')
    console.log('Baseline written: ' + baselinePath)
  } else {
    const baseline = existsSync(baselinePath) ? JSON.parse(readFileSync(baselinePath, 'utf8')) : {}
    for (const [key, rules] of Object.entries(results)) {
      const known = baseline[key] ?? {}
      for (const [rule, count] of Object.entries(rules)) {
        if (count > (known[rule] ?? 0)) failures.push(`${key}: ${rule} affects ${count} node(s), baseline ${known[rule] ?? 0}`)
      }
      for (const [rule, count] of Object.entries(known)) {
        if ((rules[rule] ?? 0) < count) failures.push(`${key}: ${rule} improved to ${rules[rule] ?? 0} (baseline ${count}); run with --update-baseline`)
      }
    }
  }

  try {
    await checkMenusInDialog(browser)
    console.log('menus in a dialog: open above it, accept clicks, Escape closes only the menu')
  } catch (error) { failures.push(`menus in a dialog: ${error.message}`) }

  try {
    await checkTutorialInDialog(browser)
    await checkTutorialInAiPanel(browser)
    await checkToastInDialog(browser)
    await checkMobileDrawer(browser)
    console.log('mobile drawer: hidden links skipped, focus kept inside while open, Escape returns focus')
    await checkLanguageSwitch(browser)
    console.log('language switch: <html lang> and the title follow the chosen language')
    await checkThemeSwitch(browser)
    console.log('theme: a pinned choice beats the system before the first paint; the button steps light, dark, auto')
    console.log('toasts in a dialog: shown inside it, closable, focus moves to the next toast')
    console.log('tutorial in a dialog: card moves into the dialog and the target stays usable')
  } catch (error) { failures.push(`overlay checks: ${error.message}`) }

  for (const name of [...dialogNames, ...Object.keys(pageDialogs)]) {
    let error = null
    try { await checkDialog(browser, name) } catch (caught) { error = caught }
    if (knownDialogFailures.has(name)) {
      if (error) console.log(`dialog ${name}: known failure (${error.message})`)
      else failures.push(`dialog ${name} now meets the keyboard contract; remove it from knownDialogFailures`)
    } else if (error) failures.push(`dialog ${name}: ${error.message}`)
    else console.log(`dialog ${name}: keyboard contract passed`)
  }
} finally {
  await browser.close()
  server.close()
}
if (failures.length) {
  console.error('Accessibility gate failed:\n- ' + failures.join('\n- '))
  process.exitCode = 1
} else console.log('Accessibility gate passed')
