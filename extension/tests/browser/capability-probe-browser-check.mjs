// Evidence for the two capabilities that stay off (all_classes_import, submission_confirmation).
// It runs the real extension against de-identified fixtures and asserts what those fixtures can
// establish, so a change to the flags or to the evidence is a visible test change. See
// docs/deployment/extension-workspace.md, "停用能力的樣本證據". Nothing reaches the live site.
import { loadPlaywright, fileURLToPath } from './browser-runtime.mjs'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const args = process.argv.slice(2).filter(arg => !arg.startsWith('--'))
const { chromium } = await loadPlaywright(args[0])
const extension = fileURLToPath(new URL('../../', import.meta.url))
const fixture = name => readFileSync(new URL(`../fixtures/${name}`, import.meta.url), 'utf8')

// The teacher's own classes come from the sidebar's 我的班級梯次 menu (fixtures/real-sidebar.html).
const sidebar = fixture('real-sidebar.html')
const ownClasses = [...sidebar.matchAll(/teach-menu[\s\S]*?<\/div>/g)].flatMap(menu => [...menu[0].matchAll(/href="\/courses\/dt\/(\d+)"/g)].map(m => m[1]))
// Each class page is the de-identified real class page, its self links moved to that class id.
const classPage = id => fixture('real-class.html').replaceAll('/courses/dt/101', `/courses/dt/${id}`)

const temporary = mkdtempSync(join(tmpdir(), 'edulog-capability-'))
const context = await chromium.launchPersistentContext(join(temporary, 'profile'), { channel: 'chromium', headless: true, locale: 'zh-TW', args: [`--disable-extensions-except=${extension}`, `--load-extension=${extension}`] })
const outcome = {}
try {
  await context.route('https://corp.orangeapple.co/**', route => {
    const path = new URL(route.request().url()).pathname, own = path.match(/^\/courses\/dt\/(\d+)(?:\/lesson_reports)?$/)
    if (route.request().method() !== 'GET') return route.fulfill({ status: 405, body: 'synthetic site is read-only' })
    if (path === '/courses/dt') return route.fulfill({ contentType: 'text/html; charset=utf-8', body: fixture('classes.html') })
    return route.fulfill({ contentType: 'text/html; charset=utf-8', body: own ? classPage(own[1]) : '<!doctype html><title>other</title>' })
  })
  const worker = context.serviceWorkers()[0] || await context.waitForEvent('serviceworker')
  const send = (tab, message) => worker.evaluate(([tab, message]) => chrome.tabs.sendMessage(tab, message), [tab, message])
  const tabOf = page => worker.evaluate(async url => (await chrome.tabs.query({})).find(t => t.url === url)?.id, page.url())
  const open = async path => { const page = await context.newPage(); await page.goto(`https://corp.orangeapple.co${path}`); await page.waitForFunction(() => document.querySelector('#edulog-extension-root')); return page }

  // 1. The shipped flags, in the content script and in every migration's capability RPC.
  const integration = readFileSync(new URL('../../sites/orange-apple/integration/integration.js', import.meta.url), 'utf8')
  assert.match(integration, /all_classes_import: false, submission_confirmation: false/)

  // 2. all_classes_import. The overview lists the branch's classes with each teacher's name, so what is
  //    visible there is not the account's scope; the sidebar menu is. Per-class reads compose: each own
  //    class collects through the shipped read path and stays scoped to its own class id.
  const overview = fixture('classes.html')
  assert.ok(/測試教師/.test(overview), 'the overview names the teacher of each class')
  assert.ok(ownClasses.length >= 2, 'the sidebar lists several own classes')
  const collected = []
  for (const id of ownClasses) {
    const page = await open(`/courses/dt/${id}`)
    const reply = await send(await tabOf(page), { type: 'integration-collect', expectedPath: `/courses/dt/${id}`, history: false })
    assert.equal(reply.error, undefined, JSON.stringify(reply.error))
    assert.equal(String(reply.data.classId), id, 'a class read is scoped to its own class id')
    // Every record the read returns carries evidence from this class's own pages only.
    const paths = new Set(reply.data.records.flatMap(r => (r.sourceEvidence || []).map(e => e.sourcePath)))
    for (const path of paths) assert.match(path, new RegExp(`^/courses/dt/${id}(?:/lesson_reports)?$`), `class ${id} read carries evidence from ${path}`)
    const enrollments = reply.data.records.filter(r => r.kind === 'enrollment')
    collected.push({ id, enrollments: enrollments.length, withoutStudentId: enrollments.filter(r => !r.student_source_id).length })
    await page.close()
  }
  outcome.allClasses = { ownClasses: ownClasses.length, enrollmentsPerClass: collected.map(c => c.enrollments), withoutStudentId: collected.map(c => c.withoutStudentId) }

  // 3. submission_confirmation. The forms carry the target (admission and report ids in the action),
  //    but no fixture holds what the site answers after 更新課堂紀錄 is pressed: no redirect target,
  //    flash text or re-rendered form. A success signal cannot be matched against a sample that does not exist.
  for (const name of ['report-modal.html', 'real-report-editor.html']) {
    const form = fixture(name)
    assert.match(form, /action="\/dt_admissions\/\d+\/reports\/\d+"/, `${name} names its target report`)
    assert.match(form, /type="submit" name="commit"/, `${name} submits natively`)
  }
  const postSubmit = ['report-submitted.html', 'report-updated.html', 'report-submit-response.html'].filter(name => { try { fixture(name); return true } catch { return false } })
  assert.deepEqual(postSubmit, [], 'a post-submit sample now exists: re-evaluate submission_confirmation')
  outcome.submission = { targetIdentity: true, postSubmitSamples: 0 }
  console.log('Capability evidence:', JSON.stringify(outcome))
  console.log('all_classes_import: per-class reads compose and stay scoped; scope must come from the sidebar menu, not the overview. Real-site pagination and account-scope samples are still missing → stays off.')
  console.log('submission_confirmation: the target is identifiable, but there is no sample of the site response after submit → stays off.')
} finally {
  await context.close()
  rmSync(temporary, { recursive: true, force: true })
}
