import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { siteFiles } from '../site-files.mjs'
import { JSDOM } from '../../../app/node_modules/jsdom/lib/api.js'

// The native 學生 cell stacks the student link, the course line, an optional phone and the
// teacher's note. Name, course and note must stay in separate fields on the rendered row.
const read = name => readFileSync(new URL(name, import.meta.url), 'utf8')
const SCRIPTS = [...siteFiles('lexicon', 'model', 'workflows'), 'sites/orange-apple/core/adapter.js']
const note = '10/31-11/01 這週上課時，請老師記得請學生回頭進行 L7、L9'
const cells = [
  `<a href="https://corp.orangeapple.co/dt_admissions/301">洪芸凱</a><br>菁英_演算法研究與應用班`,
  `<a href="/dt_admissions/302">稻杰彌</a><br>菁英_Python程式開發班<div class="admission-comment-box">${note}</div>`,
  `<a href="/dt_admissions/303">學生丙</a><small>課程丙</small> 0912-345-678`,
]
const html = read('../fixtures/unfilled-current.html').replace(/<tbody>[\s\S]*<\/tbody>/, '<tbody>' + cells.map((cell, index) =>
  `<tr><td>${cell}</td><td>週日第 1 時段 (10:00 ~ 12:00)</td><td>週日第 1 時段 (10:00 ~ 12:00)</td><td><a href="/courses/dt/101/lesson_reports?student_id=${301 + index}">填寫課堂紀錄</a></td></tr>`).join('') + '</tbody>')

test('student name, course and note render as separate fields', () => {
  const dom = new JSDOM(html, { url: 'https://corp.orangeapple.co/admissions/unfilled_report', runScripts: 'outside-only', pretendToBeVisual: true })
  const w = dom.window
  for (const file of SCRIPTS) w.eval(read(`../../${file}`))
  w.edulogSiteAdapter.enhancePage(w.document, {})
  const rows = [...w.document.querySelectorAll('.edulog-unfilled-row')]
  const field = (row, selector) => row.querySelector(selector)?.textContent ?? null
  const by = name => rows.find(row => field(row, '.edulog-unfilled-main strong') === name)
  assert.equal(rows.length, 3)
  assert.equal(field(by('洪芸凱'), '.edulog-unfilled-course'), '菁英_演算法研究與應用班')
  assert.equal(field(by('洪芸凱'), '.edulog-unfilled-note'), null)
  assert.equal(field(by('稻杰彌'), '.edulog-unfilled-course'), '菁英_Python程式開發班')
  assert.ok(field(by('稻杰彌'), '.edulog-unfilled-note').includes(note))
  assert.equal(field(by('學生丙'), '.edulog-unfilled-course'), '課程丙')
  assert.equal(w.document.querySelector('.edulog-unfilled-list').textContent.includes('0912-345-678'), false)
})
