/**
 * Demo data for tutorial mode: one classroom, one weekly class meeting today,
 * one course, one teacher, five students and one closure. Ids are fixed so lessons can link to them.
 */

export const DEMO_TIME_ZONE = 'Asia/Taipei'

const id = (kind: number, n: number) => `7e570000-0000-4000-8000-${kind.toString(16).padStart(4, '0')}${n.toString(16).padStart(8, '0')}`

export const DEMO_IDS = {
  classroom: id(1, 1),
  session: id(2, 1),
  course: id(3, 1),
  teacher: id(4, 1),
  student: (n: number) => id(5, n),
  enrollment: (n: number) => id(6, n),
  lesson: (n: number) => id(7, n),
  occurrence: (n: number) => id(8, n),
  report: (n: number) => id(9, n),
  template: (n: number) => id(10, n),
  holiday: (n: number) => id(12, n),
} as const

/** The enrollment the report lessons open (first student). */
export const DEMO_REPORT_ENROLLMENT = DEMO_IDS.enrollment(1)

export type Row = Record<string, unknown> & { id: string }

export interface DemoData {
  today: string
  timeZone: string
  classroom: Row
  session: Row
  course: Row
  teacher: Row
  lessons: Row[]
  students: Row[]
  enrollments: Row[]
  occurrences: Row[]
  reports: Row[]
  reportTemplates: Row[]
  holidays: Row[]
  /** The signed-in person's profile on the settings page (demo values, never the real profile). */
  personProfile: Record<string, string | null>
  aiNoticeAcknowledged: boolean
  aiGenerations: number
}

/** YYYY-MM-DD of `date` in the demo time zone. */
export function isoDay(date: Date, timeZone = DEMO_TIME_ZONE): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(date)
}

export function addDays(day: string, days: number): string {
  const date = new Date(`${day}T00:00:00Z`)
  date.setUTCDate(date.getUTCDate() + days)
  return date.toISOString().slice(0, 10)
}

export const weekday = (day: string) => new Date(`${day}T00:00:00Z`).getUTCDay()

const STUDENT_NAMES = ['王小明', '陳小美', '林大同', '張家豪', '李宜庭']
const LESSON_TITLES = ['認識積木與角色', '動作與座標', '重複與迴圈', '條件判斷', '變數與計分', '廣播與訊息', '清單', '自訂積木', '克隆分身', '音效與畫筆', '專題規劃', '專題發表']
const START_TIME = '16:00:00'
const END_TIME = '17:30:00'
/** Weekly meetings before and after today; more than 12 that run past today + 90 days. */
const WEEKS_BEFORE = 8
const WEEKS_AFTER = 14

export function reportRow(fields: Partial<Row> & { id: string; enrollment_id: string; class_occurrence_id: string }, at: string): Row {
  return {
    lesson_id: null, lesson_entries: [], primary_lesson_entry_id: null,
    content: '', content_document: null, attendance_status: 'pending', absence_reason: null, is_completed: false,
    progress_letter: null, class_participation: null, classroom_behavior: null,
    contact_notes: '', contact_notes_document: null, class_notes: '', class_notes_document: null,
    external_link: null, source_origin: null, source_admission_id: null, source_report_id: null,
    version: 1, last_edited_by: null, last_edited_at: null, created_at: at, updated_at: at,
    ...fields,
  }
}

export function createDemoData(now = new Date()): DemoData {
  const today = isoDay(now)
  const at = now.toISOString()
  const classroom: Row = { id: DEMO_IDS.classroom, name: '示範教室 A', color: '#10b981', address: '示範路 1 號 3 樓', phone: null, external_link: null, is_virtual: false, created_at: at, updated_at: at }
  const course: Row = { id: DEMO_IDS.course, subject: 'Scratch', stage: '入門', display_name: 'Scratch 程式入門', description: '', created_at: at, updated_at: at }
  const lessons = LESSON_TITLES.map((title, index) => ({ id: DEMO_IDS.lesson(index + 1), course_id: course.id, title, sequence: index + 1, created_at: at, updated_at: at }))
  course.lessons = lessons
  const firstDay = addDays(today, -7 * WEEKS_BEFORE)
  const rule = { id: id(11, 1), schedule_kind: 'weekly', day_of_week: weekday(today), day_of_month: null, occurrence_date: null, start_time: START_TIME, end_time: END_TIME }
  const session: Row = {
    id: DEMO_IDS.session, name: 'Scratch 週課 A 班', classroom_id: classroom.id, course_ids: [course.id], day_of_week: weekday(today),
    start_time: START_TIME, end_time: END_TIME, capacity: 8, lesson_number: 12, external_link: null,
    start_date: firstDay, end_date: null, time_zone: DEMO_TIME_ZONE, session_type: 'regular', schedule_mode: 'weekly',
    class_session_schedule_rules: [rule], created_at: at, updated_at: at,
  }
  const teacher: Row = { id: DEMO_IDS.teacher, profile_id: null, user_id: null, name: '示範老師', bio: '', created_at: at, updated_at: at }
  const students = STUDENT_NAMES.map((name, index) => ({ id: DEMO_IDS.student(index + 1), name, notes: '', external_link: null, created_at: at, updated_at: at }))
  const enrollments = students.map((student, index) => ({
    id: DEMO_IDS.enrollment(index + 1), student_id: student.id, course_id: course.id, classroom_id: classroom.id, class_session_id: session.id,
    status: 'regular', start_date: firstDay, lesson_number: 1, external_link: null, time_zone: DEMO_TIME_ZONE, koding_admission_id: null, created_at: at, updated_at: at,
  }))
  const occurrences: Row[] = []
  for (let week = -WEEKS_BEFORE; week <= WEEKS_AFTER; week += 1) {
    const day = addDays(today, week * 7)
    occurrences.push({
      id: DEMO_IDS.occurrence(week + WEEKS_BEFORE + 1), class_session_id: session.id, occurrence_date: day, status: 'scheduled',
      original_start_time: START_TIME, original_end_time: END_TIME, actual_start_time: START_TIME, actual_end_time: END_TIME,
      time_zone: DEMO_TIME_ZONE, is_conducted: week < 0 ? true : null, teacher_ids: [teacher.id], teacher_attendance: week < 0 ? { [teacher.id]: true } : {},
      created_at: at, updated_at: at,
    })
  }
  const reports: Row[] = []
  let reportNumber = 0
  for (const occurrence of occurrences) {
    const day = occurrence.occurrence_date as string
    if (day > today) continue
    const lessonIndex = Math.min(lessons.length - 1, Math.round((Date.parse(day) - Date.parse(firstDay)) / (7 * 86400000)))
    const lesson = lessons[lessonIndex]!
    const isToday = day === today
    enrollments.forEach((enrollment, index) => {
      reportNumber += 1
      // Last week's reports for two students are left unfinished, so the "incomplete reports" lesson has work to show.
      const unfinished = isToday || (day === addDays(today, -7) && index < 2)
      reports.push(reportRow({
        id: DEMO_IDS.report(reportNumber), enrollment_id: enrollment.id, class_occurrence_id: occurrence.id,
        lesson_id: isToday ? null : lesson.id,
        attendance_status: isToday ? 'pending' : 'present',
        is_completed: !unfinished,
        class_participation: unfinished ? null : 4,
        classroom_behavior: unfinished ? null : 5,
        content: unfinished ? '' : `完成「${lesson.title}」練習，能說明每個積木的用途。`,
        class_notes: unfinished ? '' : '上課專注，主動分享作品。',
      }, at))
    })
  }
  const reportTemplates: Row[] = [{
    id: DEMO_IDS.template(1), name: '一般課後回饋', instructor_id: null, teaching_id: null,
    content: '今天學習了＿＿，孩子能夠＿＿。下次可以加強＿＿。', content_document: null,
    contact_notes: '', contact_notes_document: null, class_notes: '上課專注度：＿＿', class_notes_document: null, created_at: at, updated_at: at,
  }]
  const holidays: Row[] = [{
    id: DEMO_IDS.holiday(1), name: '示範連假', kind: 'closure', start_date: addDays(today, 21), end_date: addDays(today, 23), time_zone: DEMO_TIME_ZONE,
    classroom_ids: [], class_session_ids: [], teacher_ids: [], created_at: at, updated_at: at,
  }]
  const personProfile = { full_name: '示範老師', nickname: null, contact_email: null, phone: null, birthday: null, address: null, mailing_address: null, government_id: null, bio: null }
  return { today, timeZone: DEMO_TIME_ZONE, classroom, session, course, teacher, lessons, students, enrollments, occurrences, reports, reportTemplates, holidays, personProfile, aiNoticeAcknowledged: false, aiGenerations: 0 }
}
