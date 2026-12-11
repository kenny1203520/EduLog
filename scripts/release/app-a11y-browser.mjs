// Accessibility gate for the web app. Serves the built `app/dist`, answers
// every `/api/` request with synthetic data, and:
//   1. runs axe (WCAG 2.x A/AA) on each route in light and dark color schemes
//      and compares the violations with `app-a11y-baseline.json`: a new rule or
//      more affected nodes fails, and so does a drop that was not written back,
//      so the baseline only ever shrinks;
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
const dialogs = {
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
    ])
  },
}).use(createPinia()).use(i18n).mount('#app')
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
    res.end(`<!doctype html><html lang="en"><title>Dialog fixture</title>${fixtureStyles}<div id="app"></div><script type="module" src="/__fixture/${fixtureEntry.fileName}"></script>`)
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
    // An unreadable capability summary lets every page render, so each route is scanned.
    if (path === '/api/pages/me/capabilities') return route.fulfill({ status: 503, json: { error: { code: 'UNAVAILABLE', message: 'Synthetic' } } })
    return route.fulfill({ json: { data: [], meta: { total: 0 } } })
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
    return Object.fromEntries(violations.map(v => [`${v.id} (${v.impact})`, v.nodes.length]).sort())
  } finally {
    await context.close()
  }
}

async function checkDialog(browser, name) {
  const context = await browser.newContext()
  const page = await context.newPage()
  try {
    await page.goto(origin + '/__fixture/')
    const opener = page.locator(`[data-opener="${name}"]`)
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

  for (const name of ['AppDialog', 'ConfirmModal']) {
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
