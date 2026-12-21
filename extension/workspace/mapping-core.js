import { mergeEvidence } from './mapping-presentation.js'
// Source labels are rules, never source IDs. Unknown labels remain admission-specific.
export function courseIdentity(row) {
  if (row.sourceCourseCode) return `code:${row.sourceCourseCode}`
  if (row.source_course_id) return `id:${row.source_course_id}`
  const label = (row.sourceCourseLabel || '').trim().replace(/\s+/g, ' ')
  return label ? `label:${label}` : `missing:${row.source_id}`
}
export function admissionIdentity(row) { return JSON.stringify([row.student_source_id || null,courseIdentity(row)]) }
export function classifyAdmissionIdentityChange(previous,current,{studentLinkedToExisting=false,courseLinkedToExisting=false,sameCourseLabel=false}={}) {
  let before,after
  try { before=JSON.parse(previous);after=JSON.parse(current) } catch { return 'conflict' }
  if(!Array.isArray(before)||!Array.isArray(after)||before.length!==2||after.length!==2)return 'conflict'
  const sameStudent=before[0]===after[0]
  const studentEnriched=before[0]==null&&after[0]!=null&&studentLinkedToExisting
  const sameCourse=before[1]===after[1]
  const courseEnriched=String(before[1]).startsWith('label:')&&String(after[1]).startsWith('code:')&&courseLinkedToExisting&&sameCourseLabel
  if((sameStudent||studentEnriched)&&(sameCourse||courseEnriched))return sameStudent&&sameCourse?'same':'enriched'
  return 'conflict'
}
export function groupCourses(records) {
  const groups = new Map()
  for (const row of records.filter(r => r.kind === 'enrollment')) {
    const key = courseIdentity(row)
    if (!groups.has(key)) groups.set(key, { key, label: row.sourceCourseLabel || '課程尚未辨識', sourceId: row.source_course_id || null, rows: [] })
    groups.get(key).rows.push(row)
  }
  return [...groups.values()]
}
export function rankCandidates(rows, name, label = r => r.name) {
  const exact = value => String(value || '').trim() === String(name || '').trim()
  return [...rows].sort((a,b) => Number(exact(label(b))) - Number(exact(label(a))) || String(label(a)).localeCompare(String(label(b)), 'zh-Hant') || a.id.localeCompare(b.id))
}
// Reports merge by reportId alone. Rows without one are never merged by
// content or position; they only carry attendance evidence.
export function mergeRecords(existing, incoming) {
  const identity=r=>r.kind==='report'?(r.source_id?`report:${r.source_id}`:null):`${r.kind}:${r.source_id}`
  const records = new Map(), loose = []
  const add = row => { const key = identity(row); if (!key) { loose.push(row); return } const old = records.get(key); if (!old) { records.set(key, row); return }
    const classPage = old.sourceClassBasis === 'class-page' && row.sourceClassBasis !== 'class-page'
    records.set(key, { ...old, ...Object.fromEntries(Object.entries(row).filter(([,v]) => v != null && v !== '')), ...(classPage ? { sourceClassId: old.sourceClassId, sourceClassBasis: 'class-page' } : {}), data: { ...old.data, ...row.data }, sourceEvidence: mergeEvidence(old.sourceEvidence || [], row.sourceEvidence || []) }) }
  for (const row of existing) add(row)
  for (const row of incoming) add(row)
  return [...records.values(), ...loose]
}

// Rule set for a source student this EduLog class lacks, given their regular enrollments in the
// selected course: one here is used as is; one in another class joins here as a makeup (no
// transfer); several elsewhere preselect the latest for the teacher to confirm; none creates an
// enrollment in this class when allowed.
// A student taking this class's lesson on a regular enrollment of the same course in another
// class joins as a makeup: the chosen enrollment itself says so, whenever it was chosen.
export function makeupEnrollment(enrollment, { courseId, sessionId }) {
  return Boolean(enrollment && enrollment.status === 'regular' && enrollment.course_id === courseId && enrollment.class_session_id && enrollment.class_session_id !== sessionId)
}

export function enrollmentDecision(enrollments, { studentId, courseId, sessionId, canCreate }) {
  const owned = enrollments.filter(e => e.student_id === studentId && e.course_id === courseId && e.status === 'regular')
  const here = owned.filter(e => e.class_session_id === sessionId), elsewhere = owned.filter(e => e.class_session_id && e.class_session_id !== sessionId)
  if (here.length === 1) return { kind: null, enrollmentId: here[0].id }
  if (here.length) return null
  if (elsewhere.length === 1) return { kind: 'makeup', enrollmentId: elsewhere[0].id }
  if (elsewhere.length > 1) return { kind: 'makeup-choose', enrollmentId: [...elsewhere].sort((a, b) => String(b.start_date || '').localeCompare(String(a.start_date || '')))[0].id }
  return canCreate ? { kind: 'enrollment', enrollmentId: 'new' } : null
}
