import test from 'node:test'
import assert from 'node:assert/strict'
import vm from 'node:vm'
import { readFileSync } from 'node:fs'
import { JSDOM } from '../../../app/node_modules/jsdom/lib/api.js'
import { labels } from '../../workspace/workspace-model.js'
import { historyIdentity } from '../../workspace/history-sync.js'
import { comparison, decisionResult, semanticValue } from '../../workspace/review-ui.js'
import { choiceCards } from '../../workspace/views/choice.js'

// Render the real preview diff list with only its page-level collaborators stubbed.
const script = readFileSync(new URL('../../workspace/workspace.js', import.meta.url), 'utf8')
const slice = (from, to) => script.slice(script.indexOf(from), script.indexOf(to))
const labelsScript = slice('const fieldLabels', 'const node =')
const namesScript = slice('function staleTargetNames(', 'function renderDifferences()')
const renderScript = slice('function renderDifferences()', 'function refreshStaleReviewBatchRows()')
const valueScript = slice('function identifierDetails(', '// 完成 view')

function renderFixture(row, overwrite = []) {
  const dom = new JSDOM('<div id="interrupt-title"></div><div id="diff-list"></div><div id="counts"></div><button id="apply"></button><span id="apply-label"></span>')
  const document = dom.window.document
  const work = { id: 'work', status: 'paused', needs: [], batches: [{ key: 'batch', rows: [{ source_id: row.source_id, overwrite, record: { kind: row.kind } }] }], snapshot: { records: [] } }
  const context = vm.createContext({
    window: dom.window, document, work, labels, historyIdentity, comparison, decisionResult, semanticValue, choiceCards, JSON, Set,
    node: (tag, text, className) => { const n = document.createElement(tag); if (text !== undefined) n.textContent = text; if (className) n.className = className; return n },
    $: id => document.getElementById(id),
    previewResults: [{ batchIndex: 0, rows: [row] }], historyPlan: [], syncing: true,
    context: { students: [{ id: 'student-uuid', name: '王小明' }], courses: [{ id: 'course-uuid', display_name: '數學A' }], enrollments: [{ id: 'enrollment-uuid', student_id: 'student-uuid', course_id: 'course-uuid' }], classrooms: [], class_sessions: [], lessons: [], source_links: [], permissions: {} },
    say() {}, renderReviewBlockers() {}, renderAutoDecisions() {}, summarizeImportRows: () => ({}), currentImportIssueCounts: () => ({ pending: 0, skipped: 0 }), updateApplyAvailability() {}, show() {}, stage() {}, staleReasonLabel: () => '', notice() {}, runLatest() {},
  })
  vm.runInContext(`${labelsScript}\n${namesScript}\n${valueScript}\n${renderScript}`, context)
  context.renderDifferences()
  return { dom, document, work, context }
}

const reportRow = () => ({
  kind: 'history_report', source_id: '282103:report:6746694', status: 'updated',
  before: { enrollment_id: 'enrollment-uuid', report_date: '2026-12-05', content: '舊內容', attendance_status: 'present' },
  after: { enrollment_id: 'enrollment-uuid', report_date: '2026-12-05', content: '新內容', attendance_status: 'present' },
})

test('changed fields stay visible while matching fields collapse into a closed group', () => {
  const { dom, document } = renderFixture(reportRow())
  const row = document.querySelector('#diff-list > details')
  assert.equal(row.open, true)
  const same = row.querySelector(':scope > details.diff-same-fields')
  assert.ok(same)
  assert.equal(same.open, false)
  assert.equal(same.querySelector('summary').textContent, '其餘 3 個欄位一致')
  assert.equal(same.querySelectorAll(':scope > .review-comparison').length, 3)
  const changed = row.querySelectorAll(':scope > .review-comparison')
  assert.equal(changed.length, 1)
  assert.equal(changed[0].querySelector('h4').textContent, '學習表現')
  assert.equal(changed[0].closest('.diff-same-fields'), null)
  assert.equal(changed[0].querySelector('.diff-changed').textContent, '內容不同')
  dom.window.close()
})

test('row title keeps the source id and adds the student, course, date and changed count', () => {
  const { dom, document } = renderFixture(reportRow())
  const title = document.querySelector('#diff-list > details > summary').textContent
  assert.equal(title, '歷史報告 · 282103:report:6746694 · 王小明 · 數學A · 2026-12-05 · 更新 · 1 個欄位不同')
  dom.window.close()
})

test('enrollment references show names with the raw identifier in a closed disclosure', () => {
  const { dom, document } = renderFixture(reportRow())
  const card = [...document.querySelectorAll('.review-comparison')].find(item => item.querySelector('h4').textContent === '報名')
  assert.match(card.querySelector('.review-sides').textContent, /王小明 · 數學A/)
  assert.doesNotMatch(card.querySelector('.review-sides').textContent, /enrollment-uuid/)
  const identifier = card.querySelector('details.diff-identifier')
  assert.equal(identifier.open, false)
  assert.equal(identifier.querySelector('summary').textContent, '顯示識別碼')
  assert.equal(identifier.querySelector('code').textContent, 'enrollment-uuid')
  dom.window.close()
})

test('choosing keep or source records the overwrite field', () => {
  const { dom, document, work } = renderFixture(reportRow())
  const choice = document.querySelector('#diff-list > details > .review-comparison .choice')
  const pick = value => { const input = choice.querySelector(`input[value="${value}"]`); input.checked = true; input.dispatchEvent(new dom.window.Event('change', { bubbles: true })) }
  assert.equal(choice.value, 'keep')
  pick('source')
  assert.deepEqual([...work.batches[0].rows[0].overwrite], ['content'])
  assert.equal(work.previewDirty, true)
  pick('keep')
  assert.deepEqual([...work.batches[0].rows[0].overwrite], [])
  dom.window.close()
})

test('unchanged student rows stay closed and show the student name', () => {
  const { dom, document } = renderFixture({ kind: 'student', source_id: '99032', status: 'unchanged', before: { name: '王小明' }, after: { name: '王小明' } })
  const row = document.querySelector('#diff-list > details')
  assert.equal(row.open, false)
  assert.equal(row.querySelector('summary').textContent, '學生 · 99032 · 王小明 · 無變更')
  assert.equal(row.querySelector('.diff-same-fields summary').textContent, '其餘 1 個欄位一致')
  dom.window.close()
})

test('rows with no readable name keep the source id only', () => {
  const { dom, document } = renderFixture({ kind: 'history_report', source_id: '1:report:2', status: 'unchanged', before: { enrollment_id: 'missing' }, after: { enrollment_id: 'missing' } })
  assert.equal(document.querySelector('#diff-list > details > summary').textContent, '歷史報告 · 1:report:2 · 無變更')
  dom.window.close()
})
