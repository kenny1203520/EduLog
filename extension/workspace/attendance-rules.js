// Attendance rules for the integrated workspace.
// "Pending" and the system's own "absent because the source class did not list
// this student" are not teacher decisions, so the source may replace them.
export const AUTO_ABSENT_REASON = '原站點名單無此學生（自動）'
const attendanceFields = ['attendance_status', 'absence_reason']
export const autoDecisionKey = (...parts) => parts.join(':')

export function isAutoAbsent(report) {
  return report?.attendance_status === 'absent' && report?.absence_reason === AUTO_ABSENT_REASON
}

export function isOverridableAttendance(report) {
  return !report || report.attendance_status == null || report.attendance_status === 'pending' || isAutoAbsent(report)
}

/**
 * Lets the source attendance replace the EduLog value without a conflict.
 * A source status other than absent clears the absence reason.
 */
export function applyAttendanceOverride(item) {
  const report = item.comparisonReport
  if (!report || !Object.hasOwn(item.data || {}, 'attendance_status')) return false
  if (item.data.attendance_status !== 'absent' && report.absence_reason) {
    item.data.absence_reason = ''
    if (item.sourceData) item.sourceData.absence_reason = ''
    if (!item.includedFields.includes('absence_reason')) item.includedFields.push('absence_reason')
  }
  const fields = attendanceFields.filter(field => item.includedFields.includes(field) && Object.hasOwn(item.data, field))
  item.conflicts = item.conflicts.filter(field => !fields.includes(field))
  item.autoOverwrite = [...new Set([...(item.autoOverwrite || []), ...fields])]
  item.attendanceOverride = fields.length > 0
  return item.attendanceOverride
}

/** True when applying the change replaces attendance a person entered. */
export function overwritesTeacherValue(item) {
  return ['present', 'source_absent', 'pending'].includes(item.action) && Boolean(item.attendance_status) && item.attendance_status !== 'pending' && !isAutoAbsent(item)
}

/** The source value to sync for one lesson. A later lesson also shows as not taken yet, so it is not a value. */
export function sourceAttendanceStatus(status, date, today) {
  if (status === 'present' || status === 'absent') return status
  return status === 'pending' && date <= today ? status : null
}

const attendanceLabels = { present: '出席', absent: '不出席', pending: '待點名' }

export function attendanceChange(item) {
  if (item.action === 'restore') return { before: '自動不出席', after: '待點名', why: '原站名單已有此學生' }
  const current = attendanceLabels[item.attendance_status] || attendanceLabels.pending
  const before = item.attendance_status === 'absent' && item.absence_reason ? `${current}（${item.absence_reason}）` : current
  if (item.action === 'absent') return { before, after: '不出席', why: AUTO_ABSENT_REASON }
  if (item.action === 'pending') return { before, after: '待點名', why: '原站尚未點名' }
  return { before, after: item.action === 'present' ? '出席' : '不出席', why: '原站' }
}

/**
 * Per-day input for the server's automatic attendance check.
 * The 課次報告 grid is the only class roster the source has; a day is sent only
 * when every student the grid lists in class on that day maps to a known EduLog
 * enrollment, so an unmapped student can never be mistaken for an absent one.
 */
export function planAutoAttendance({ sessionRoster, rosterComplete, targets, sourceStatus = () => null, dateFrom, dateTo }) {
  const days = [], skipped = []
  if (!rosterComplete || !sessionRoster) return { days, skipped }
  for (const date of Object.keys(sessionRoster).sort((a,b)=>a.localeCompare(b))) {
    if (dateFrom && date < dateFrom || dateTo && date > dateTo) continue
    const cells = sessionRoster[date] || {}
    const inClass = Object.entries(cells).filter(([, cell]) => cell?.state === 'in-class')
    if (!inClass.length) { skipped.push({ date, reason: 'no-class' }); continue }
    // An unmapped source student could be any EduLog student, so that day never infers an
    // absence; attendance the source gives for mapped students still applies.
    const unresolved = inClass.filter(([admission]) => { const target = targets.get(admission); return !target || (!target.id && !target.isNew) })
    if (unresolved.length) skipped.push({ date, reason: 'unmapped', admissions: unresolved.map(([admission]) => admission) })
    const keep = []
    for (const [admission, cell] of inClass) {
      const target = targets.get(admission)
      if (target?.id && !target.isNew) keep.push({ enrollment_id: target.id, source_status: sourceStatus(admission, date, cell) })
    }
    // Holiday cells leave that student's day untouched.
    const holiday = Object.entries(cells).filter(([, cell]) => cell?.state === 'holiday').map(([admission]) => targets.get(admission)?.id).filter(Boolean)
    days.push({ date, keep: [...new Map(keep.map(entry => [entry.enrollment_id, entry])).values()], skip_enrollment_ids: [...new Set(holiday)], ...(unresolved.length ? { partial: true } : {}) })
  }
  return { days, skipped }
}

/**
 * Server attendance decisions that may be written: writable ones, except an inferred
 * absence on a partial day, where an unmapped source student could be that EduLog student.
 */
export function writableAttendance(items = [], days = []) {
  const partial = new Set(days.filter(day => day.partial).map(day => day.date))
  return items.filter(item => item.can_write && !(item.action === 'absent' && partial.has(String(item.date).slice(0, 10))))
}
