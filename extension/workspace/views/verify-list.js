// What EduLog holds compared with the source, after a sync or on a check-only read.
// EduLog comes first and the source second, as everywhere else (MASTER §6.14).
import { h, icon } from '../../shared/render.js'
import { say } from './strings.js'

const reasons = { 'not-written': 'ws.verifyNotWritten', differs: 'ws.verifyDiffers', 'no-write': 'ws.verifyNoWrite', 'needs-review': 'ws.verifyNeedsReview', unmapped: 'ws.verifyUnmapped', 'no-target': 'ws.verifyNoTarget', 'source-read': 'ws.verifySourceRead' }

/** results: verifySync rows, or null when there is only the saved summary. */
export function renderVerify(host, { summary, results = [], error, fieldLabel, fieldValue, onResync }) {
  host.hidden = !summary && !error
  if (host.hidden) { host.replaceChildren(); return }
  const head = h('div', { class: 'panel-head' }, say(h('h2'), 'ws.verifyTitle'),
    h('p', { class: 'verify-summary', role: 'status' }, error ? say(h('span'), 'ws.verifyFailed', { message: error }) : say(h('span'), 'ws.verifySummary', summary)))
  const text = value => value == null || value === '' ? say(h('span', { class: 'caption' }), 'ws.verifyBlank') : h('span', { 'data-source-raw': '' }, value)
  const side = (key, field, value) => h('div', { class: 'verify-side' }, say(h('span', { class: 'caption' }), key), text(value == null ? value : fieldValue(field, value)))
  const report = result => h('section', { class: 'verify-item' },
    h('h3', {}, h('span', { 'data-source-raw': '' }, result.name), h('span', { class: 'ow-date' }, result.date)),
    ...(result.reason ? [h('p', { class: 'verify-reason' }, icon('alert'), say(h('span'), reasons[result.reason]))] : []),
    ...result.fields.filter(row => row.state !== 'ok').map(row => h('div', { class: 'verify-field', dataset: { state: row.state } },
      h('p', { class: 'verify-reason' }, row.state === 'choice' ? '' : icon('alert'), h('b', {}, fieldLabel(row.field)), say(h('span'), row.state === 'choice' ? 'ws.verifyChoice' : reasons[row.reason])),
      h('div', { class: 'verify-pair' }, side('ws.overwriteBefore', row.field, row.edulog), side('ws.overwriteAfter', row.field, row.source)))))
  const open = results.filter(result => ['missing', 'unverified'].includes(result.status))
  const kept = results.filter(result => result.status === 'kept')
  host.replaceChildren(head, ...open.map(report),
    ...(kept.length ? [h('details', { class: 'verify-kept' }, h('summary', {}, say(h('span'), 'ws.verifyKeptList', { count: kept.length })), ...kept.map(report))] : []),
    ...(onResync && summary?.missing ? [h('div', { class: 'verify-actions' }, h('button', { type: 'button', class: 'btn btn-secondary', id: 'verify-resync', onclick: onResync }, icon('rotate'), say(h('span'), 'ws.verifyResync')))] : []))
}
