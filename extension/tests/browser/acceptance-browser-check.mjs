// Release acceptance in a real browser: the unpacked MV3 extension in a persistent profile, the
// teaching site routed to de-identified fixtures and a local stand-in for the EduLog API. Nothing
// reaches the live site or a deployed API. Covers what ACCEPTANCE*.md used to leave to a person:
// side-load, native 200% zoom (chrome.tabs.setZoom, not a CSS/DPR stand-in), keyboard-only use,
// short viewports, a service-worker restart, and reading and reopening ~600 source reports.
import { loadPlaywright, browserTargets, fileURLToPath } from './browser-runtime.mjs'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const args = process.argv.slice(2).filter(arg => !arg.startsWith('--'))
const { chromium } = await loadPlaywright(args[0])
const output = args[1] ? fileURLToPath(new URL(`file:///${args[1].replace(/\\/g, '/')}/`)) : fileURLToPath(new URL('../artifacts/acceptance/', import.meta.url))
mkdirSync(output, { recursive: true })
const root = new URL('../../', import.meta.url), fixture = name => readFileSync(new URL(`../fixtures/${name}`, import.meta.url), 'utf8')
const REPORTS = 600, TOKEN = 'a'.repeat(64), USER = '00000000-0000-4000-8000-000000000008'
const id = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`

// One admission's history list with REPORTS weekly rows, in the structure of fixtures/history.html.
export function historyPage(count = REPORTS) {
  const day = index => new Date(Date.UTC(2015, 0, 3) + index * 7 * 864e5).toISOString().slice(0, 10)
  const rows = Array.from({ length: count }, (_, index) => `<tr><td>${index + 1}</td><td>${day(index)}</td><td>L${index + 1}</td><td>L${index + 1}</td><td>出席</td><td><p>評語：測試評語 ${index + 1}</p></td><td></td></tr>`).join('')
  return fixture('history.html').replace(/<tbody>.*<\/tbody>/s, `<tbody>${rows}</tbody>`).replace('總堂數：15', `總堂數：${count}`)
}

const apiCalls = []
const json = (res, body, status = 200) => { res.writeHead(status, { 'content-type': 'application/json' }); res.end(JSON.stringify(body)) }
const server = createServer((req, res) => {
  const url = new URL(req.url, 'http://127.0.0.1'), path = url.pathname.replace(/^\/api\/extension\/v1/, '')
  if (!url.pathname.startsWith('/api/extension/v1/')) return res.writeHead(404).end()
  apiCalls.push(`${req.method} ${path}`)
  if (req.headers.authorization !== `Bearer ${TOKEN}`) return json(res, { error: { code: 'EXTENSION_AUTH_INVALID', message: 'x' } }, 401)
  if (path === '/me') return json(res, { data: { user_id: USER, settings_url: `http://127.0.0.1:${server.address().port}/dashboard/settings`, connection: { installation_id: 'synthetic', device_name: 'acceptance' }, capabilities: { teaching_data_import: true, report_prefill: true, catalog_v1: true, mapping_memory: true, multi_course_import: true, enrollment_history_reports: true, work_record_metadata: true } } })
  if (path === '/work-records') return json(res, { data: { items: [], next_cursor: null } })
  if (path === '/catalog') return json(res, { data: { items: [], next_cursor: null, limit: 50 } })
  return json(res, { data: {} })
})
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
const api = `http://127.0.0.1:${server.address().port}`

// The teacher grants the EduLog origin while pairing; this copy declares it so no prompt is needed.
const temporary = mkdtempSync(join(tmpdir(), 'edulog-acceptance-')), extension = join(temporary, 'extension')
const source = fileURLToPath(root)
cpSync(source, extension, { recursive: true, filter: path => !/[\\/](tests|dist|node_modules)([\\/]|$)/.test(path.slice(source.length)) })
const manifest = JSON.parse(readFileSync(join(extension, 'manifest.json'), 'utf8'))
manifest.host_permissions.push('http://127.0.0.1/*')
writeFileSync(join(extension, 'manifest.json'), JSON.stringify(manifest))

const failures = []
async function check(label, body) {
  const started = Date.now()
  try { await body(); console.log(`ok   ${label} (${Date.now() - started} ms)`) }
  catch (error) { failures.push(`${label}: ${error.message}`); console.error(`FAIL ${label}\n${error.stack}`) }
}

// Layout facts of one page, measured inside its shadow roots too.
const layout = page => page.evaluate(() => {
  const doc = document.scrollingElement || document.documentElement
  const roots = [document, ...[...document.querySelectorAll('*')].filter(e => e.shadowRoot).map(e => e.shadowRoot)]
  const clipped = []
  for (const r of roots) for (const e of r.querySelectorAll('button,a[href],input,select,textarea,[tabindex]:not([tabindex="-1"])')) {
    const box = e.getBoundingClientRect(), style = getComputedStyle(e)
    if (!box.width || !box.height || style.visibility === 'hidden') continue
    if (box.right > innerWidth + 1 + scrollX && !e.closest('[data-scroll-x], .table-responsive, table')) clipped.push((e.textContent || e.getAttribute('aria-label') || e.id || e.tagName).trim().slice(0, 40))
  }
  return { overflow: doc.scrollWidth - doc.clientWidth, width: innerWidth, height: innerHeight, dpr: devicePixelRatio, clipped }
})
const noOverflow = (facts, where) => {
  assert.ok(facts.overflow <= 1, `${where}: page scrolls sideways by ${facts.overflow}px at ${facts.width}px`)
  assert.deepEqual(facts.clipped, [], `${where}: controls cut off at the right edge`)
}

// The class-page toolbar enables 同步本班 once the worker has confirmed the connection.
const toolbarReady = page => page.waitForFunction(() => [...(document.querySelector('#edulog-extension-root')?.shadowRoot?.querySelectorAll('button') || [])].some(b => b.textContent.includes('同步本班') && !b.disabled), null, { timeout: 20000 })

// Walk the focus order with Tab only. Every stop must be visible, show a focus indicator and sit inside
// the viewport once focused; the walk must come back round (no trap) and reach the named controls.
async function tabWalk(page, { stops = 80, must = [] } = {}) {
  await page.evaluate(() => { document.activeElement?.blur?.(); window.focus() })
  const seen = []
  for (let i = 0; i < stops; i++) {
    await page.keyboard.press('Tab')
    const facts = await page.evaluate(() => {
      let e = document.activeElement
      while (e?.shadowRoot?.activeElement) e = e.shadowRoot.activeElement
      if (!e || e === document.body) return null
      const style = getComputedStyle(e), box = e.getBoundingClientRect()
      const ring = (style.outlineStyle !== 'none' && Number.parseFloat(style.outlineWidth) > 0) || (style.boxShadow && style.boxShadow !== 'none')
      const name = (e.getAttribute('aria-label') || e.textContent || e.value || e.id || e.tagName).trim().replace(/\s+/g, ' ').slice(0, 40)
      return { key: name + '|' + e.tagName + '|' + Math.round(box.x) + ',' + Math.round(box.y), name, ring, visible: box.width > 0 && box.height > 0, inView: box.bottom > 0 && box.top < innerHeight && box.right > 0 && box.left < innerWidth }
    })
    if (!facts) { if (seen.length) break; continue }
    if (seen.length && facts.key === seen[0].key) break
    seen.push(facts)
  }
  assert.ok(seen.length > 0, 'Tab reaches no control')
  for (const stop of seen) {
    assert.ok(stop.visible, `focus lands on a hidden control: ${stop.name}`)
    assert.ok(stop.ring, `no visible focus indicator on ${stop.name}`)
    assert.ok(stop.inView, `focused control is outside the viewport: ${stop.name}`)
  }
  for (const name of must) assert.ok(seen.some(stop => stop.name.includes(name)), `Tab never reaches “${name}” (reached: ${seen.map(s => s.name).join(' / ')})`)
  return seen
}

try {
  for (const [name, options] of browserTargets()) {
    // Branded Chrome refuses --load-extension; Playwright's Chromium is the Chrome stand-in. Edge loads it.
    const channel = options.channel === 'chrome' ? 'chromium' : options.channel
    const profile = join(temporary, `profile-${name}`), shots = join(output, name); mkdirSync(shots, { recursive: true })
    const errors = []
    const launch = async () => {
      const context = await chromium.launchPersistentContext(profile, { channel, headless: true, locale: 'zh-TW', viewport: { width: 1280, height: 900 }, args: [`--disable-extensions-except=${extension}`, `--load-extension=${extension}`] })
      context.on('page', page => page.on('pageerror', error => errors.push(`${page.url()}: ${error.message}`)))
      await context.route('https://corp.orangeapple.co/**', route => {
        const path = new URL(route.request().url()).pathname
        const body = path === '/courses/dt/101' ? fixture('real-class.html') : /^\/dt_admissions\/\d+$/.test(path) ? historyPage() : '<!doctype html><html lang="zh-Hant"><title>other</title><body>other</body></html>'
        return route.fulfill({ contentType: 'text/html; charset=utf-8', body })
      })
      const worker = context.serviceWorkers()[0] || await context.waitForEvent('serviceworker')
      return { context, worker, extensionId: new URL(worker.url()).hostname }
    }
    let { context, worker, extensionId } = await launch()
    const page = async (path, viewport) => { const p = await context.newPage(); if (viewport) await p.setViewportSize(viewport); await p.goto(path.startsWith('http') ? path : `chrome-extension://${extensionId}/${path}`); return p }
    const tabOf = p => worker.evaluate(async url => (await chrome.tabs.query({})).find(tab => tab.url === url)?.id, p.url())
    const zoom = async (p, factor) => { const tab = await tabOf(p); await worker.evaluate(([tab, factor]) => chrome.tabs.setZoom(tab, factor), [tab, factor]); await p.waitForFunction(f => Math.abs(devicePixelRatio - f) < 0.01, factor); return worker.evaluate(tab => chrome.tabs.getZoom(tab), tab) }
    try {
      await check(`${name}: side-load — worker, manifest, content script, scope`, async () => {
        assert.match(extensionId, /^[a-p]{32}$/)
        assert.equal(await worker.evaluate(() => chrome.runtime.getManifest().version), manifest.version)
        assert.equal(await worker.evaluate(() => chrome.runtime.getManifest().manifest_version), 3)
        // Paired as the popup would leave it: origin, token and expiry in trusted storage.
        await worker.evaluate(([origin, token, user]) => chrome.storage.local.set({ edulogExtension: { origin, token, tokenExpiresAt: new Date(Date.now() + 864e5).toISOString(), userId: user, settingsUrl: `${origin}/dashboard/settings` } }), [api, TOKEN, USER])
        const popup = await page('popup/popup.html', { width: 360, height: 600 })
        await popup.waitForFunction(() => document.body.innerText.length > 0)
        const status = await popup.evaluate(() => chrome.runtime.sendMessage({ type: 'get-edulog-integration-status', force: true }))
        assert.equal(status?.status, 'connected', JSON.stringify(status))
        const sourcePage = await page('https://corp.orangeapple.co/courses/dt/101')
        await sourcePage.waitForFunction(() => document.querySelector('#edulog-extension-root')?.shadowRoot?.querySelector('button'))
        assert.equal(await sourcePage.evaluate(() => Boolean(window.chrome?.storage)), false, 'the source page must not see extension storage')
        const other = await page('https://corp.orangeapple.co/elsewhere')
        await other.waitForLoadState('load')
        await popup.screenshot({ path: join(shots, 'side-load-popup.png') })
        await sourcePage.screenshot({ path: join(shots, 'side-load-class.png') })
        await Promise.all([popup.close(), sourcePage.close(), other.close()])
      })

      await check(`${name}: native 200% zoom — popup, class page and workspace`, async () => {
        const popup = await page('popup/popup.html', { width: 720, height: 900 })
        await popup.waitForFunction(() => document.body.innerText.length > 0)
        assert.equal(await zoom(popup, 2), 2)
        const popupFacts = await layout(popup)
        assert.equal(popupFacts.width, 360, 'a 720px window at 200% lays out at 360 CSS px')
        noOverflow(popupFacts, 'popup at 200%')
        await popup.screenshot({ path: join(shots, 'zoom-200-popup.png') })
        const sourcePage = await page('https://corp.orangeapple.co/courses/dt/101', { width: 1280, height: 900 })
        await sourcePage.waitForFunction(() => document.querySelector('#edulog-extension-root')?.shadowRoot?.querySelector('button'))
        assert.equal(await zoom(sourcePage, 2), 2)
        const shell = await sourcePage.evaluate(() => { const box = document.querySelector('#edulog-extension-root').shadowRoot.querySelector('button').getBoundingClientRect(); return { right: box.right, bottom: box.bottom, w: innerWidth, h: innerHeight } })
        assert.ok(shell.right <= shell.w && shell.bottom <= shell.h, `EduLog toolbar leaves the viewport at 200%: ${JSON.stringify(shell)}`)
        await sourcePage.screenshot({ path: join(shots, 'zoom-200-class.png') })
        const workspace = await page('workspace/workspace.html?flow=work', { width: 1280, height: 900 })
        await workspace.waitForLoadState('load')
        assert.equal(await zoom(workspace, 2), 2)
        await workspace.waitForTimeout(300)
        noOverflow(await layout(workspace), 'workspace at 200%')
        await workspace.screenshot({ path: join(shots, 'zoom-200-workspace.png') })
        // Zoom is per origin; put it back so later checks start at 100%.
        await zoom(popup, 1); await zoom(sourcePage, 1)
        await Promise.all([popup.close(), sourcePage.close(), workspace.close()])
      })

      await check(`${name}: keyboard only — popup, class-page toolbar and workspace`, async () => {
        const popup = await page('popup/popup.html', { width: 360, height: 600 })
        await popup.waitForFunction(() => document.body.innerText.length > 0)
        await tabWalk(popup)
        const sourcePage = await page('https://corp.orangeapple.co/courses/dt/101')
        await sourcePage.waitForFunction(() => document.querySelector('#edulog-extension-root')?.shadowRoot?.querySelector('button'))
        await toolbarReady(sourcePage)
        await tabWalk(sourcePage, { stops: 200, must: ['同步本班'] })
        const workspace = await page('workspace/workspace.html?flow=work')
        await workspace.waitForLoadState('load'); await workspace.waitForTimeout(300)
        await tabWalk(workspace)
        await Promise.all([popup.close(), sourcePage.close(), workspace.close()])
      })

      await check(`${name}: short viewports — 1440×480 and 1024×400`, async () => {
        for (const viewport of [{ width: 1440, height: 480 }, { width: 1024, height: 400 }]) {
          const workspace = await page('workspace/workspace.html?flow=work', viewport)
          await workspace.waitForLoadState('load'); await workspace.waitForTimeout(300)
          noOverflow(await layout(workspace), `workspace ${viewport.width}×${viewport.height}`)
          await tabWalk(workspace)
          await workspace.screenshot({ path: join(shots, `short-${viewport.width}x${viewport.height}-workspace.png`) })
          const sourcePage = await page('https://corp.orangeapple.co/courses/dt/101', viewport)
          await sourcePage.waitForFunction(() => document.querySelector('#edulog-extension-root')?.shadowRoot?.querySelector('button'))
          const shell = await sourcePage.evaluate(() => document.querySelector('#edulog-extension-root').shadowRoot.querySelector('button').getBoundingClientRect().bottom)
          assert.ok(shell <= viewport.height, `EduLog toolbar is below the fold at ${viewport.height}px`)
          await sourcePage.screenshot({ path: join(shots, `short-${viewport.width}x${viewport.height}-class.png`) })
          await Promise.all([workspace.close(), sourcePage.close()])
        }
      })

      await check(`${name}: ~${REPORTS} reports — read from the source page and reopened from the work store`, async () => {
        const sourcePage = await page('https://corp.orangeapple.co/courses/dt/101')
        await sourcePage.waitForFunction(() => document.querySelector('#edulog-extension-root'))
        const tab = await tabOf(sourcePage), started = Date.now()
        const read = await worker.evaluate(tab => chrome.tabs.sendMessage(tab, { type: 'integration-history', expectedPath: '/courses/dt/101', historyPath: '/dt_admissions/301' }), tab)
        const readMs = Date.now() - started
        assert.equal(read.error, undefined, JSON.stringify(read.error))
        const reports = (read.data || []).filter(record => record.kind === 'report')
        assert.equal(reports.length, REPORTS, `read ${reports.length} of ${REPORTS} reports`)
        assert.ok(readMs < 15000, `reading ${REPORTS} reports took ${readMs} ms`)
        // The same records saved as one import work through the real worker and IndexedDB segments.
        const store = await page('popup/popup.html')
        const owner = { instance: api, userId: USER }
        const work = { id: id(600), type: 'import', status: 'collected', revision: 1, sourceTab: tab, sourcePath: '/courses/dt/101', snapshot: { sourceOrigin: 'https://corp.orangeapple.co', classId: '101', title: '測試班級', records: reports, admissionPaths: ['/dt_admissions/301'] }, history: { paths: ['/dt_admissions/301'], next: 1 } }
        const saveMs = await store.evaluate(async ([work, owner]) => { const { workStore } = await import(chrome.runtime.getURL('shared/work-store.js')); const t = performance.now(); await workStore.put(work, owner); return performance.now() - t }, [work, owner])
        assert.ok(saveMs < 5000, `saving ${REPORTS} reports took ${Math.round(saveMs)} ms`)
        const workspace = await page('workspace/workspace.html?flow=work')
        const opened = Date.now()
        await workspace.waitForFunction(() => document.body.innerText.includes('測試班級'), null, { timeout: 15000 })
        const openMs = Date.now() - opened
        noOverflow(await layout(workspace), `work log with ${REPORTS} reports`)
        await workspace.screenshot({ path: join(shots, `reports-${REPORTS}-work-log.png`) })
        // Reopen it from the keyboard and wait for the import view with every source report.
        await workspace.getByRole('button', { name: '繼續' }).focus()
        const reopened = Date.now()
        await workspace.keyboard.press('Enter')
        await workspace.waitForFunction(count => new RegExp(`${count}\\s*筆原站資料`).test(document.body.innerText), REPORTS, { timeout: 20000 })
        const reopenMs = Date.now() - reopened
        assert.ok(reopenMs < 10000, `reopening ${REPORTS} reports took ${reopenMs} ms`)
        noOverflow(await layout(workspace), `import view with ${REPORTS} reports`)
        await tabWalk(workspace, { stops: 120 })
        await workspace.screenshot({ path: join(shots, `reports-${REPORTS}-reopened.png`) })
        console.log(`     read ${readMs} ms · save ${Math.round(saveMs)} ms · work log ${openMs} ms · reopen ${reopenMs} ms`)
        await Promise.all([sourcePage.close(), store.close(), workspace.close()])
      })

      await check(`${name}: service-worker restart — state survives and the worker wakes on demand`, async () => {
        const popup = await page('popup/popup.html')
        await popup.evaluate(() => chrome.runtime.sendMessage({ type: 'set-ui-preferences', enabled: false }))
        const before = await popup.evaluate(() => chrome.runtime.sendMessage({ type: 'get-edulog-installation' }))
        // Stop the extension's worker through DevTools, as Chrome does after 30 s idle, and watch its status.
        const cdp = await context.newCDPSession(popup), statuses = []
        const scriptURL = `chrome-extension://${extensionId}/background/service-worker.js`
        cdp.on('ServiceWorker.workerVersionUpdated', event => { for (const v of event.versions) if (v.scriptURL === scriptURL) statuses.push(v) })
        const reach = async (status, after) => {
          for (let i = 0; i < 100 && !statuses.slice(after).some(v => v.runningStatus === status); i++) await popup.waitForTimeout(100)
          assert.ok(statuses.slice(after).some(v => v.runningStatus === status), `the worker never reached ${status}: ${statuses.map(v => v.runningStatus).join(' → ')}`)
        }
        await cdp.send('ServiceWorker.enable')
        await reach('running', 0)
        const mark = statuses.length
        await cdp.send('ServiceWorker.stopWorker', { versionId: statuses.at(-1).versionId })
        await reach('stopped', mark)
        const restart = statuses.length
        // The stopped worker restarts for the next message.
        const after = await popup.evaluate(() => chrome.runtime.sendMessage({ type: 'get-edulog-installation' }))
        await reach('running', restart)
        assert.equal(after.installation_id, before.installation_id)
        assert.equal((await popup.evaluate(() => chrome.runtime.sendMessage({ type: 'get-ui-preferences' }))).enabled, false)
        await popup.evaluate(() => chrome.runtime.sendMessage({ type: 'set-ui-preferences', enabled: true }))
        const status = await popup.evaluate(() => chrome.runtime.sendMessage({ type: 'get-edulog-integration-status', force: true }))
        assert.equal(status?.status, 'connected')
        // A saved work reopens after the restart.
        const workspace = await page('workspace/workspace.html?flow=work')
        await workspace.waitForFunction(() => document.body.innerText.includes('測試班級'), null, { timeout: 15000 })
        await cdp.detach(); await Promise.all([popup.close(), workspace.close()])
        // A browser restart is the harder case: a fresh worker on the same profile.
        await context.close(); ({ context, worker, extensionId } = await launch())
        const resumed = await page('popup/popup.html')
        assert.equal((await resumed.evaluate(() => chrome.runtime.sendMessage({ type: 'get-edulog-installation' }))).installation_id, before.installation_id)
        await resumed.close()
      })
      assert.deepEqual(errors, [], 'page errors')
    } catch (error) { failures.push(`${name}: ${error.message}`); console.error(error) }
    finally { await context.close() }
  }
} finally {
  server.close()
  rmSync(temporary, { recursive: true, force: true })
}
if (failures.length) { console.error(`\n${failures.length} acceptance check(s) failed:\n- ${failures.join('\n- ')}`); process.exitCode = 1 }
else console.log('Acceptance checks passed')
