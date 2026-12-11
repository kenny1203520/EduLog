import type { SandboxRequest, SandboxRoute } from './sandboxBackend'
import { sandboxError } from './sandboxBackend'
import { reportRow, type DemoData, type Row } from './demoSeed'

/*
 * The endpoints the tutorial lessons touch, answered from demo data in the
 * same shapes as the real API (see server/src/routes/**). Anything else
 * fails with TUTORIAL_UNSUPPORTED.
 */

const db = (request: SandboxRequest) => request.data.data
const now = () => new Date().toISOString()
const list = (query: URLSearchParams, name: string) => (query.get(name) ?? '').split(',').filter(Boolean)

function classSessionRef(data: DemoData) {
  const { session, classroom } = data
  return { id: session.id, name: session.name, time_zone: session.time_zone, classroom_id: classroom.id, classrooms: { id: classroom.id, name: classroom.name, color: classroom.color } }
}

const occurrenceOut = (data: DemoData, occurrence: Row) => ({ ...occurrence, class_sessions: classSessionRef(data) })

function findOccurrence(data: DemoData, id: string) {
  const occurrence = data.occurrences.find(row => row.id === id)
  if (!occurrence) throw sandboxError(404, 'NOT_FOUND', 'Occurrence was not found')
  return occurrence
}
function findReport(data: DemoData, id: string) {
  const report = data.reports.find(row => row.id === id)
  if (!report) throw sandboxError(404, 'NOT_FOUND', 'Report was not found')
  return report
}
function findEnrollment(data: DemoData, id: string) {
  const enrollment = data.enrollments.find(row => row.id === id)
  if (!enrollment) throw sandboxError(404, 'NOT_FOUND', 'Enrollment was not found')
  return enrollment
}
const studentOf = (data: DemoData, enrollment: Row) => data.students.find(row => row.id === enrollment.student_id)!
const lessonOf = (data: DemoData, id: unknown) => data.lessons.find(row => row.id === id) ?? null

function enrollmentOut(data: DemoData, enrollment: Row) {
  const { course, classroom, session } = data
  return {
    ...enrollment,
    courses: { id: course.id, subject: course.subject, stage: course.stage, display_name: course.display_name },
    classrooms: { name: classroom.name, address: classroom.address },
    class_sessions: { id: session.id, name: session.name, day_of_week: session.day_of_week, start_time: session.start_time, end_time: session.end_time, capacity: session.capacity, time_zone: session.time_zone, session_type: session.session_type, schedule_mode: session.schedule_mode, class_session_schedule_rules: session.class_session_schedule_rules },
    students: { id: studentOf(data, enrollment).id, name: studentOf(data, enrollment).name },
  }
}

function reportListOut(data: DemoData, report: Row) {
  const enrollment = findEnrollment(data, report.enrollment_id as string)
  const occurrence = findOccurrence(data, report.class_occurrence_id as string)
  const lesson = lessonOf(data, report.lesson_id)
  return {
    ...report,
    enrollments: { id: enrollment.id, student_id: enrollment.student_id, course_id: enrollment.course_id, students: { id: enrollment.student_id, name: studentOf(data, enrollment).name }, courses: { id: data.course.id, subject: data.course.subject, display_name: data.course.display_name } },
    class_occurrences: { id: occurrence.id, occurrence_date: occurrence.occurrence_date, actual_start_time: occurrence.actual_start_time, actual_end_time: occurrence.actual_end_time, original_start_time: occurrence.original_start_time, original_end_time: occurrence.original_end_time, time_zone: occurrence.time_zone, class_session_id: data.session.id, class_sessions: { id: data.session.id, name: data.session.name, classroom_id: data.classroom.id, classrooms: { id: data.classroom.id, name: data.classroom.name } } },
    lessons: lesson ? { id: lesson.id, title: lesson.title, sequence: lesson.sequence } : null,
  }
}

const filled = (value: unknown) => typeof value === 'string' ? value.trim().length > 0 : value !== null && value !== undefined

/** The five-field completion rule the incomplete-reports page uses. */
function missingFields(report: Row) {
  return {
    missingContent: !filled(report.content), missingLesson: !filled(report.lesson_id), missingProgress: !report.is_completed && !filled(report.progress_letter),
    missingParticipation: !filled(report.class_participation), missingBehavior: !filled(report.classroom_behavior),
  }
}
function isIncomplete(report: Row) {
  return report.attendance_status === 'present' && Object.values(missingFields(report)).some(Boolean)
}

function incompleteRow(data: DemoData, report: Row) {
  const enrollment = findEnrollment(data, report.enrollment_id as string)
  const occurrence = findOccurrence(data, report.class_occurrence_id as string)
  return {
    id: report.id, reportId: report.id, enrollmentId: enrollment.id, occurrenceId: occurrence.id, sessionId: data.session.id, classroomId: data.classroom.id, courseId: data.course.id,
    studentName: studentOf(data, enrollment).name, className: data.session.name, classroomName: data.classroom.name,
    date: occurrence.occurrence_date, timeZone: occurrence.time_zone, startTime: occurrence.actual_start_time, endTime: occurrence.actual_end_time,
    content: report.content, contentDocument: report.content_document, lessonId: report.lesson_id, progressLetter: report.progress_letter,
    ...missingFields(report), isIncomplete: true, isMissing: false, isCompleted: report.is_completed, attendanceStatus: report.attendance_status, absenceReason: report.absence_reason,
    classParticipation: report.class_participation, classroomBehavior: report.classroom_behavior, contactNotes: report.contact_notes, classNotes: report.class_notes,
    externalLink: report.external_link, version: report.version, updatedAt: report.updated_at,
  }
}

function incompleteRows(data: DemoData) {
  return data.reports.filter(isIncomplete)
    .map(report => incompleteRow(data, report))
    .sort((a, b) => String(b.date).localeCompare(String(a.date)))
}

const REPORT_WRITABLE = new Set(['lesson_id', 'is_completed', 'progress_letter', 'lesson_entries', 'primary_lesson_entry_id', 'attendance_status', 'absence_reason', 'class_participation', 'classroom_behavior', 'content', 'content_document', 'contact_notes', 'contact_notes_document', 'class_notes', 'class_notes_document', 'external_link'])

function patchReport(report: Row, body: Record<string, unknown>) {
  const expected = body.expected_version
  if (typeof expected === 'number' && expected !== report.version) throw sandboxError(409, 'VERSION_CONFLICT', 'The report was changed by someone else')
  for (const [key, value] of Object.entries(body)) if (REPORT_WRITABLE.has(key)) report[key] = value
  const entries = Array.isArray(report.lesson_entries) ? report.lesson_entries as Row[] : []
  const primary = entries.find(entry => entry.id === report.primary_lesson_entry_id) ?? entries[0]
  if (primary && body.lesson_entries) {
    report.lesson_id = primary.lesson_id ?? null
    report.is_completed = Boolean(primary.is_completed)
    report.progress_letter = primary.progress_letter ?? null
  }
  report.version = (report.version as number) + 1
  report.updated_at = now()
  report.last_edited_at = report.updated_at
  return report
}

function occurrencesInRange(data: DemoData, query: URLSearchParams) {
  const ids = list(query, 'ids')
  if (ids.length) return data.occurrences.filter(row => ids.includes(row.id))
  const start = query.get('start') ?? '0000-01-01'
  const end = query.get('end') ?? '9999-12-31'
  const sessions = list(query, 'session_ids')
  return data.occurrences.filter(row => (row.occurrence_date as string) >= start && (row.occurrence_date as string) <= end && (!sessions.length || sessions.includes(row.class_session_id as string)))
}

function reportsFor(data: DemoData, occurrenceId: string) {
  return data.reports.filter(row => row.class_occurrence_id === occurrenceId)
}

/** Creates the empty reports of a class meeting, as the server does when a lesson is opened. */
function provisionReports(data: DemoData, occurrence: Row) {
  for (const enrollment of data.enrollments) {
    if (data.reports.some(row => row.enrollment_id === enrollment.id && row.class_occurrence_id === occurrence.id)) continue
    data.reports.push(reportRow({ id: crypto.randomUUID(), enrollment_id: enrollment.id, class_occurrence_id: occurrence.id }, now()))
  }
  return reportsFor(data, occurrence.id)
}

function progressContextLessons(data: DemoData) {
  return data.lessons.map(lesson => ({ id: lesson.id, sequence: lesson.sequence, title: lesson.title }))
}

const page = (rows: unknown[], query: URLSearchParams) => {
  const limit = Number(query.get('limit') ?? 100)
  const offset = Number(query.get('offset') ?? 0)
  return { data: rows.slice(offset, offset + limit), meta: { limit, offset, total: rows.length } }
}

const byName = (a: Row, b: Row) => String(a.name).localeCompare(String(b.name), 'zh-Hant')
const matches = (value: unknown, search: string | null) => !search?.trim() || String(value ?? '').toLowerCase().includes(search.trim().toLowerCase())
const courseOut = (data: DemoData) => ({ ...data.course, lessons: data.lessons.filter(row => row.course_id === data.course.id).sort((a, b) => Number(a.sequence) - Number(b.sequence)) })
const NO_SENSITIVE_SECTIONS = { schools: { read: false, update: false }, personal: { read: false, update: false }, contacts: { read: false, update: false }, credentials: { read: false, update: false } }

function teacherOut(data: DemoData) {
  const { teacher } = data
  return { id: teacher.id, user_id: null, name: teacher.name, bio: teacher.bio, bio_document: null, email: null, phone: null, class_count: 1, archived_at: null, created_at: teacher.created_at, updated_at: teacher.updated_at }
}

const aiBootstrap = (data: DemoData) => ({
  enabled: true,
  notice: { version: 1, acknowledged: data.aiNoticeAcknowledged },
  default_model_row_id: 'tutorial-demo-model',
  sources: [{ model_row_id: 'tutorial-demo-model', model_id: 'demo', display_name: '示範模型（教學模式）', provider: 'anthropic', credential_scope: 'site', credential_label: '教學模式', quota_weight: 0, is_default: true }],
  quota: { remaining: 99, periodic: null, one_time: { total: 99, used: 0, remaining: 99 } },
  warnings: [], kept_suggestions: [], latest: null, has_draft: false,
  preferences: { tone: 'warm', length: 'medium', last_model_row_id: 'tutorial-demo-model' },
})

export const SANDBOX_ROUTES: readonly SandboxRoute[] = [
  // App shell
  { method: 'GET', path: '/accounts/pending/count', handler: () => ({ count: 0, can_review: false }) },
  // No preferences row: the app keeps its own editor settings and time zone.
  { method: 'GET', path: '/pages/me/preferences', handler: () => ({ preferences: null, visibility: { classroom: [], class_session: [] } }) },
  { method: 'PATCH', path: '/user-preferences/me', handler: () => ({}) },
  { method: 'GET', path: '/rbac/capability', handler: ({ query }) => ({ allowed: query.get('permission') !== 'teaching.roles.manage' }) },

  // Dashboard
  {
    method: 'GET', path: '/pages/dashboard', handler: (request) => {
      const data = db(request)
      const start = request.query.get('start') ?? data.today
      const end = request.query.get('end') ?? data.today
      const pending = incompleteRows(data)
      return {
        pendingReportsScope: 'my_present',
        stats: { totalStudents: data.students.length, activeCourses: 1, pendingReportsCount: pending.length, pendingReportsScope: 'my_present' },
        pendingReports: pending.slice(0, 3),
        occurrences: data.occurrences.filter(row => (row.occurrence_date as string) >= start && (row.occurrence_date as string) <= end).map(row => occurrenceOut(data, row)),
      }
    },
  },

  // Option lists (the report reference panel's filters)
  { method: 'GET', path: '/courses', envelope: true, handler: (request) => page([db(request).course], request.query) },
  { method: 'GET', path: '/classrooms', envelope: true, handler: (request) => page([db(request).classroom], request.query) },
  {
    method: 'GET', path: '/class-sessions', envelope: true, handler: (request) => {
      const { session, classroom } = db(request)
      return page([{ id: session.id, name: session.name, classroom_id: classroom.id }], request.query)
    },
  },
  {
    method: 'GET', path: '/pages/classrooms/overview', handler: (request) => {
      const { session, classroom } = db(request)
      return {
        classrooms: [classroom], count: 1, hiddenClassroomIds: [], hiddenSessionIds: [],
        classSessions: [{ ...session, classroom_id: classroom.id, classrooms: { id: classroom.id, name: classroom.name, color: classroom.color } }], sessionCount: 1,
      }
    },
  },

  // Class meeting workspace
  {
    method: 'GET', path: '/pages/class-sessions/:id/workspace', envelope: true, handler: (request) => {
      const data = db(request)
      const rosterDate = request.query.get('occurrence_date') ?? data.today
      const { session, classroom } = data
      return {
        data: {
          session: { ...session, classrooms: { name: classroom.name, address: classroom.address, external_link: null }, schedule_rules: session.class_session_schedule_rules, roster_date: rosterDate, current_enrollments: data.enrollments.length },
          enrollments: data.enrollments.map(row => ({ ...row, students: { name: studentOf(data, row).name }, courses: { subject: data.course.subject, stage: data.course.stage, display_name: data.course.display_name } })),
          teachers: [{ id: data.teacher.id, user_id: null, name: data.teacher.name }],
        },
        meta: { total: data.enrollments.length, roster_date: rosterDate },
      }
    },
  },
  { method: 'GET', path: '/class-sessions/:id', handler: (request) => db(request).session },
  { method: 'GET', path: '/occurrences', envelope: true, handler: (request) => page(occurrencesInRange(db(request), request.query).map(row => occurrenceOut(db(request), row)), request.query) },
  {
    method: 'POST', path: '/occurrences/generate', envelope: true, handler: (request) => {
      const data = db(request)
      const start = String(request.body.start_date ?? '')
      const end = String(request.body.end_date ?? '')
      const rows = data.occurrences.filter(row => (row.occurrence_date as string) >= start && (row.occurrence_date as string) <= end)
      return { data: rows.map(row => occurrenceOut(data, row)), meta: { generated: 0 } }
    },
  },
  {
    method: 'GET', path: '/occurrences/:sessionId/preferred', handler: (request) => {
      const data = db(request)
      const date = request.query.get('date') ?? data.today
      const row = data.occurrences.find(item => item.occurrence_date === date)
      return row ? occurrenceOut(data, row) : null
    },
  },
  {
    method: 'GET', path: '/occurrences/:sessionId/navigation', handler: (request) => {
      const data = db(request)
      const date = request.query.get('date') ?? data.today
      const sorted = [...data.occurrences].sort((a, b) => String(a.occurrence_date).localeCompare(String(b.occurrence_date)))
      const previous = [...sorted].reverse().find(row => (row.occurrence_date as string) < date)
      const next = sorted.find(row => (row.occurrence_date as string) > date)
      return { previous: previous ? occurrenceOut(data, previous) : null, next: next ? occurrenceOut(data, next) : null }
    },
  },
  {
    method: 'GET', path: '/class-sessions/:id/report-completion', handler: (request) => {
      const data = db(request)
      const from = request.query.get('from') ?? '0000-01-01'
      const to = request.query.get('to') ?? '9999-12-31'
      return data.occurrences.filter(row => (row.occurrence_date as string) >= from && (row.occurrence_date as string) <= to).map(row => {
        const reports = reportsFor(data, row.id)
        return { occurrence_id: row.id, occurrence_date: row.occurrence_date, total: reports.length, completed: reports.filter(report => !isIncomplete(report) && report.attendance_status !== 'pending').length }
      })
    },
  },
  { method: 'GET', path: '/class-sessions/:id/roster-flags', handler: () => [] },
  { method: 'GET', path: '/holidays/check', handler: () => ({ matched: false }) },
  { method: 'GET', path: '/occurrences/:id/lesson-transfers', handler: () => [] },
  {
    method: 'POST', path: '/occurrences/:id/reports', handler: (request) => provisionReports(db(request), findOccurrence(db(request), request.params.id!)),
  },
  {
    method: 'PATCH', path: '/occurrences/:id', handler: (request) => {
      const data = db(request)
      const occurrence = findOccurrence(data, request.params.id!)
      if ('is_conducted' in request.body) occurrence.is_conducted = request.body.is_conducted
      if (request.body.teacher_attendance && typeof request.body.teacher_attendance === 'object') occurrence.teacher_attendance = { ...(occurrence.teacher_attendance as object), ...(request.body.teacher_attendance as object) }
      occurrence.updated_at = now()
      return occurrenceOut(data, occurrence)
    },
  },
  {
    method: 'GET', path: '/class-sessions/:id/teachers', handler: (request) => {
      const { teacher } = db(request)
      return [{ ...teacher, effective_from: db(request).session.start_date, effective_to: null, role_id: null, role: { id: 'tutorial-role', name: '授課老師', code: 'teacher' } }]
    },
  },
  {
    method: 'GET', path: '/reports/progress-summary', handler: (request) => {
      const data = db(request)
      const ids = list(request.query, 'enrollment_ids')
      return data.reports.filter(row => ids.includes(row.enrollment_id as string)).map(row => ({
        id: row.id, lesson_entry_id: null, enrollment_id: row.enrollment_id, class_occurrence_id: row.class_occurrence_id, lesson_id: row.lesson_id, is_completed: row.is_completed,
        progress_letter: row.progress_letter, attendance_status: row.attendance_status, created_at: row.created_at, updated_at: row.updated_at,
        class_occurrences: { occurrence_date: findOccurrence(data, row.class_occurrence_id as string).occurrence_date },
      }))
    },
  },
  { method: 'GET', path: '/lessons', envelope: true, handler: (request) => page(db(request).lessons, request.query) },
  { method: 'GET', path: '/occurrences/:id/report-progress-gaps', handler: (request) => list(request.query, 'enrollment_ids').map(enrollment_id => ({ enrollment_id, gaps: [] })) },
  { method: 'GET', path: '/copy-templates', envelope: true, handler: (request) => page([], request.query) },

  // Reports
  {
    method: 'GET', path: '/reports', envelope: true, handler: (request) => {
      const data = db(request)
      const enrollmentId = request.query.get('enrollment_id')
      const occurrenceId = request.query.get('class_occurrence_id')
      const rows = data.reports.filter(row => (!enrollmentId || row.enrollment_id === enrollmentId) && (!occurrenceId || row.class_occurrence_id === occurrenceId))
      return page(rows.map(row => reportListOut(data, row)), request.query)
    },
  },
  { method: 'GET', path: '/reports/:id', handler: (request) => findReport(db(request), request.params.id!) },
  { method: 'PATCH', path: '/reports/:id', handler: (request) => patchReport(findReport(db(request), request.params.id!), request.body) },
  {
    method: 'POST', path: '/reports', handler: (request) => {
      const data = db(request)
      const report = reportRow({ id: crypto.randomUUID(), enrollment_id: String(request.body.enrollment_id), class_occurrence_id: String(request.body.class_occurrence_id) }, now())
      data.reports.push(report)
      return report
    },
  },
  {
    method: 'GET', path: '/reports/:id/lesson-entry-options', handler: (request) => {
      const data = db(request)
      const report = findReport(data, request.params.id!)
      return { enrollments: [{ id: report.enrollment_id, course_id: data.course.id, course_name: data.course.display_name, lessons: progressContextLessons(data) }] }
    },
  },
  {
    method: 'GET', path: '/enrollments/:id/report-progress-context', handler: (request) => {
      const data = db(request)
      const occurrence = data.occurrences.find(row => row.id === request.query.get('occurrence_id'))
      const date = (occurrence?.occurrence_date as string | undefined) ?? data.today
      const reports = data.reports.filter(row => row.enrollment_id === request.params.id).map(row => ({
        id: row.id, lesson_entry_id: null, parent_enrollment_id: row.enrollment_id, can_open_report: true, lesson_id: row.lesson_id, is_completed: row.is_completed,
        progress_letter: row.progress_letter, attendance_status: row.attendance_status, occurrence_date: findOccurrence(data, row.class_occurrence_id as string).occurrence_date,
      }))
      const prior = reports.filter(row => (row.occurrence_date as string) < date).sort((a, b) => String(b.occurrence_date).localeCompare(String(a.occurrence_date)))[0] ?? null
      return { enrollment_id: request.params.id, occurrence_date: date, lessons: progressContextLessons(data), reports, latest_prior_report: prior }
    },
  },
  { method: 'GET', path: '/report-versions', envelope: true, handler: (request) => page([], request.query) },
  { method: 'GET', path: '/report-templates', envelope: true, handler: (request) => page(db(request).reportTemplates, request.query) },
  {
    method: 'POST', path: '/report-templates', handler: (request) => {
      const template = { ...request.body, id: crypto.randomUUID(), created_at: now(), updated_at: now() } as Row
      db(request).reportTemplates.push(template)
      return template
    },
  },
  {
    method: 'PATCH', path: '/report-templates/:id', handler: (request) => {
      const template = db(request).reportTemplates.find(row => row.id === request.params.id)
      if (!template) throw sandboxError(404, 'NOT_FOUND', 'Template was not found')
      return Object.assign(template, request.body, { updated_at: now() })
    },
  },

  // Student report page
  { method: 'GET', path: '/enrollments/:id', handler: (request) => enrollmentOut(db(request), findEnrollment(db(request), request.params.id!)) },
  {
    method: 'GET', path: '/pages/enrollments/:id/reports', envelope: true, handler: (request) => {
      const data = db(request)
      const enrollment = findEnrollment(data, request.params.id!)
      const rows = data.reports.filter(row => row.enrollment_id === enrollment.id).map(row => reportListOut(data, row))
        .sort((a, b) => String(b.class_occurrences.occurrence_date).localeCompare(String(a.class_occurrences.occurrence_date)))
      const result = page(rows, request.query)
      return { data: { enrollment: enrollmentOut(data, enrollment), reports: result.data, count: rows.length }, meta: result.meta }
    },
  },
  { method: 'GET', path: '/enrollments/:id/effective-transfer-targets', handler: () => [] },
  { method: 'GET', path: '/student-suspensions', envelope: true, handler: (request) => page([], request.query) },
  { method: 'POST', path: '/enrollment-history/list', handler: () => ({ items: [], next_cursor: null }) },
  {
    method: 'GET', path: '/enrollments/:id/class-timeline', handler: (request) => {
      const data = db(request)
      const enrollment = findEnrollment(data, request.params.id!)
      return {
        enrollment_id: enrollment.id,
        segments: [{ class_session_id: data.session.id, class_session_name: data.session.name, classroom_id: data.classroom.id, effective_from: enrollment.start_date, effective_to: null }],
        transfers: [], lesson_transfers: [],
        reports: data.reports.filter(row => row.enrollment_id === enrollment.id).map(row => ({
          id: row.id, occurrence_id: row.class_occurrence_id, occurrence_date: findOccurrence(data, row.class_occurrence_id as string).occurrence_date,
          class_session_id: data.session.id, class_session_name: data.session.name, is_completed: row.is_completed, is_blank: !filled(row.content), placement: 'regular',
        })),
      }
    },
  },

  // AI report assistant (scripted; the generation stream itself is in aiStream.ts)
  { method: 'GET', path: '/ai/report-assist/reports/:id', handler: (request) => aiBootstrap(db(request)) },
  { method: 'GET', path: '/ai/report-assist/reports/:id/generations', handler: () => [] },
  {
    method: 'POST', path: '/ai/report-assist/notice/acknowledge', handler: (request) => {
      db(request).aiNoticeAcknowledged = true
      return { version: 1, acknowledged: true }
    },
  },
  { method: 'PUT', path: '/ai/report-assist/preferences', handler: (request) => ({ ...request.body }) },
  { method: 'POST', path: '/ai/report-assist/generations/:id/adoptions', handler: () => ({}) },
  { method: 'PUT', path: '/ai/report-assist/generations/:id/suggestions/:index', handler: () => ({}) },

  // Incomplete reports
  {
    method: 'GET', path: '/pages/reports/incomplete', envelope: true, handler: (request) => {
      const search = request.query.get('search')?.trim()
      const rows = incompleteRows(db(request)).filter(row => !search || String(row.studentName).includes(search))
      return page(rows, request.query)
    },
  },

  // Students
  {
    method: 'GET', path: '/pages/students/overview', envelope: true, handler: (request) => {
      const rows = db(request).students.filter(row => matches(row.name, request.query.get('search'))).sort(byName)
      return page(rows.map(row => ({ ...row, notes_document: null, current_school: null })), request.query)
    },
  },
  {
    method: 'POST', path: '/students', handler: (request) => {
      const name = String(request.body.name ?? '').trim()
      if (!name) throw sandboxError(400, 'VALIDATION_ERROR', 'Name is required')
      const student: Row = { id: crypto.randomUUID(), name, notes: '', external_link: null, created_at: now(), updated_at: now() }
      db(request).students.push(student)
      return student
    },
  },
  {
    method: 'GET', path: '/pages/students/:id/profile', handler: (request) => {
      const data = db(request)
      const student = data.students.find(row => row.id === request.params.id)
      if (!student) throw sandboxError(404, 'NOT_FOUND', 'Student was not found')
      const enrollments = data.enrollments.filter(row => row.student_id === student.id).map(row => enrollmentOut(data, row))
      // The demo profile has no private sections, so none of their endpoints are needed.
      return { ...student, notes_document: null, current_school: null, enrollments, capabilities: NO_SENSITIVE_SECTIONS }
    },
  },

  // Courses
  { method: 'GET', path: '/pages/courses/overview', envelope: true, handler: (request) => page([courseOut(db(request))], request.query) },
  {
    method: 'POST', path: '/lessons', handler: (request) => {
      const data = db(request)
      const title = String(request.body.title ?? '').trim()
      if (!title || request.body.course_id !== data.course.id) throw sandboxError(400, 'VALIDATION_ERROR', 'A course and a title are required')
      const sequence = Number(request.body.sequence) || data.lessons.length + 1
      const row: Row = { id: crypto.randomUUID(), course_id: data.course.id, title, sequence, created_at: now(), updated_at: now() }
      data.lessons.push(row)
      return row
    },
  },

  // Holidays
  {
    method: 'GET', path: '/pages/holidays/overview', envelope: true, handler: (request) => {
      const rows = db(request).holidays.filter(row => matches(row.name, request.query.get('search')))
        .sort((a, b) => String(a.start_date).localeCompare(String(b.start_date)))
      return page(rows, request.query)
    },
  },
  { method: 'GET', path: '/holidays', envelope: true, handler: (request) => page(db(request).holidays, request.query) },
  {
    method: 'POST', path: '/holidays', handler: (request) => {
      const { body } = request
      const ids = (value: unknown) => Array.isArray(value) ? value.map(String) : []
      if (!body.start_date || !body.end_date || String(body.end_date) < String(body.start_date)) throw sandboxError(400, 'VALIDATION_ERROR', 'A valid date range is required')
      const kind = body.kind === 'teacher_leave' ? 'teacher_leave' : 'closure'
      const row: Row = {
        id: crypto.randomUUID(), name: String(body.name ?? '').trim() || null, kind, start_date: body.start_date, end_date: body.end_date,
        time_zone: body.time_zone ?? db(request).timeZone, classroom_ids: ids(body.classroom_ids), class_session_ids: ids(body.class_session_ids),
        teacher_ids: kind === 'teacher_leave' ? ids(body.teacher_ids) : [], created_at: now(), updated_at: now(),
      }
      db(request).holidays.push(row)
      return row
    },
  },

  // Teachers
  { method: 'GET', path: '/teachers', envelope: true, handler: (request) => page([db(request).teacher], request.query) },
  {
    method: 'GET', path: '/pages/teachers/overview', envelope: true, handler: (request) => {
      const status = request.query.get('status') ?? 'active'
      const rows = status === 'archived' ? [] : [teacherOut(db(request))].filter(row => matches(row.name, request.query.get('search')))
      const result = page(rows, request.query)
      return {
        data: { teachers: result.data, statistics: { totalTeachers: 1, linkedAccounts: 0, unlinkedAccounts: 1, unassignedTeachers: 0, archivedTeachers: 0 } },
        meta: result.meta,
      }
    },
  },

  {
    method: 'GET', path: '/pages/teachers/:id/assignments', handler: (request) => {
      const { teacher, session, classroom } = db(request)
      if (request.params.id !== teacher.id) return []
      return [{
        class_session_id: session.id, class_session_name: session.name, classroom_id: classroom.id, classroom_name: classroom.name, classroom_color: classroom.color,
        role_id: 'tutorial-instructor-role', role_code: 'instructor', role_name: '授課教師', effective_from: session.start_date, effective_to: null, is_current: true, can_manage: false,
      }]
    },
  },

  // Personal settings: demo values only. The account's real sign-in methods,
  // tokens and keys are never read or shown in tutorial mode.
  {
    method: 'GET', path: '/pages/settings/overview', handler: () => ({
      preferences: null, capabilities: {}, tabs: { personal: true, system: false }, sections: { teaching: { roles: false, permissions: false }, system: {} },
    }),
  },
  { method: 'GET', path: '/pages/me/person-profile', handler: (request) => db(request).personProfile },
  {
    method: 'PATCH', path: '/pages/me/person-profile', handler: (request) => {
      const profile = db(request).personProfile
      for (const key of Object.keys(profile)) if (key in request.body) profile[key] = request.body[key] == null ? null : String(request.body[key])
      return profile
    },
  },
  {
    method: 'GET', path: '/auth/capabilities', handler: () => ({
      providers: [], methods: { password: true, emailOtp: false, magicLink: false, sms: false, saml: false, passkeys: false },
      mfa: { totp: false, phone: false, webauthn: false, recoveryCodes: false }, unavailable: [],
    }),
  },
  { method: 'GET', path: '/auth/me/factors', handler: () => [] },
  { method: 'GET', path: '/auth/me/identities', handler: () => ({ identities: [], providers: [], manual_linking: false }) },
  { method: 'GET', path: '/auth/outbound/grants', handler: () => [] },
  { method: 'GET', path: '/extension/tokens', handler: () => [] },
  { method: 'GET', path: '/ai/me/credentials', handler: () => ({ credentials: [], secret_storage_available: false }) },
]
