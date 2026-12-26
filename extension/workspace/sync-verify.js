// Checks, after a sync, that EduLog holds what the source saved. The expected values come from
// the source records, never from the write list, so a field the writer left out is still found.
import { mappedReport } from './import-field-mappings.js'
import { composedNotes, containsText, openTextFields, overlayNotes } from './history-sync.js'

const fields = ['attendance_status','absence_reason','lesson_id','is_completed','progress_letter','class_participation','classroom_behavior','content','contact_notes','class_notes','external_link']
const follows = { absence_reason: 'attendance_status', is_completed: 'lesson_id', progress_letter: 'lesson_id' }
const blank = value => value == null || value === ''
const same = (a, b) => String(a ?? '').replace(/\r\n/g, '\n').trim() === String(b ?? '').replace(/\r\n/g, '\n').trim()

function kept(record, field, options) {
  for (const key of [field, follows[field]].filter(Boolean)) {
    if (['keep', 'skip'].includes(record.historyFieldDecisions?.[key])) return true
    if ((record.syncFieldOverrides?.[key] ?? options.syncFields?.[key]) === false) return true
  }
  return field === 'class_notes' && !options.includeInternal && record.syncFieldOverrides?.class_notes !== true
}

// What the lesson report holds: lesson progress lives in the primary entry once there are entries.
function valuesOf(report) {
  const primary = report.lesson_entries?.find(entry => entry.id === report.primary_lesson_entry_id)
  return primary ? { ...report, lesson_id: primary.lesson_id, is_completed: primary.is_completed, progress_letter: primary.progress_letter } : report
}

function verify(item, archives, routes, lessons, options) {
  const { record, target } = item, base = { key: item.key, record, name: target?.name || record.sourceStudentName || record.enrollment_source_id, date: record.date }
  if (!target?.id) return { ...base, status: 'unverified', reason: 'no-target', fields: [] }
  if (record.sourceReadStatus === 'failed') return { ...base, status: 'unverified', reason: 'source-read', fields: [] }
  const rows = routes.get(target.id) || [], archive = (archives.get(target.id) || []).find(row => row.source_report_id === record.source_id)
  const route = rows.find(row => row.report?.source_report_id === record.source_id)
    || (archive?.linked_report_id && rows.find(row => row.report?.id === archive.linked_report_id))
    || (item.occurrence && rows.find(row => row.id === item.occurrence.id))
  const saved = route ? (route.report ? valuesOf(route.report) : {}) : archive || {}
  const mapped = mappedReport(record, target.courseId, lessons)
  const expected = { ...mapped.data, class_notes: composedNotes(record),
    external_link: `https://corp.orangeapple.co/dt_admissions/${record.enrollment_source_id}/reports/${record.source_id}/edit` }
  const result = []
  for (const field of fields) {
    // A source value that cannot be mapped cannot be compared, and must not pass as complete.
    if (mapped.blockedFields?.includes(field)) { if (!kept(record, field, options)) result.push({ field, state: 'unverified', reason: 'unmapped', source: null, edulog: saved[field] ?? null }); continue }
    const source = expected[field], edulog = saved[field] ?? null
    if (blank(source) || (field === 'absence_reason' && expected.attendance_status !== 'absent')) continue
    const merged = record.historyMerge?.[field]?.text
    let state = same(source, edulog) || (field === 'class_notes' && !blank(edulog) && same(overlayNotes(edulog, source), overlayNotes(edulog, ''))) || (openTextFields.includes(field) && containsText(edulog, source)) ? 'ok' : blank(edulog) ? 'missing' : 'different', reason
    if (state !== 'ok') {
      if (kept(record, field, options) || (merged !== undefined && same(merged, edulog))) state = 'choice'
      else reason = route?.can_write === false ? 'no-write' : item.category === 'needs' || item.pendingMapping ? 'needs-review' : state === 'missing' ? 'not-written' : 'differs'
    }
    result.push({ field, state, ...(reason ? { reason } : {}), source, edulog })
  }
  const has = (...states) => result.some(row => states.includes(row.state))
  return { ...base, destination: route ? 'lesson' : 'history', fields: result,
    status: has('missing', 'different') ? 'missing' : has('unverified') ? 'unverified' : has('choice') ? 'kept' : 'complete',
    ...(item.reason ? { note: item.reason } : {}) }
}

// Rows the sync writes nothing for by design: there is nothing to compare.
function untouched({ category, record }, options) {
  return ['unfilled','other-admission','skipped'].includes(category)
    || (category === 'system-excluded' && (record.sourceRowType === 'system-excluded' || record.date < options.dateFrom || record.date > options.dateTo))
}

export function verifySync({ items, archives = new Map(), routes = new Map(), lessons = [], options = {} }) {
  return items.filter(item => item.record?.kind === 'report' && item.record.source_id && item.record.date && !untouched(item, options))
    .map(item => verify(item, archives, routes, lessons, options))
}

export function verifySummary(results) {
  const count = status => results.filter(result => result.status === status).length
  return { complete: count('complete'), missing: count('missing'), kept: count('kept'), unverified: count('unverified') }
}
