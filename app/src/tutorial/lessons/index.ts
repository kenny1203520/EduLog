import { lessonId, type ActionStep, type ExplainStep, type Lesson, type LessonGroup, type Step } from '../model'
import { DEMO_IDS, DEMO_REPORT_ENROLLMENT } from '../sandbox/demoSeed'

type StepShape = Omit<ExplainStep, 'titleKey' | 'bodyKey'> | Omit<ActionStep, 'titleKey' | 'bodyKey'>

/** Order of the groups in the tutorial centre. */
export const LESSON_GROUPS: readonly LessonGroup[] = ['basics', 'teaching', 'students', 'scheduling', 'admin']

// Permissions shared by several lessons. Only keys the capability summary
// returns can be checked here (lessons.spec.ts enforces it), so `.list`
// stands in for the read permission it implies.
const SESSION_READ = 'teaching.class_sessions.list'
const REPORT_EDIT = ['teaching.reports.list', 'teaching.reports.update'] as const

const REPORT_SAVE = { on: 'request', method: 'PATCH', path: /^\/reports\/[^/]+$/ } as const

/** Builds a lesson whose text lives under `tour.lessons.<key>` in the locale files. */
function lesson(
  id: string,
  fields: Omit<Lesson, 'id' | 'titleKey' | 'summaryKey' | 'steps'>,
  steps: readonly StepShape[],
): Lesson {
  const key = `tour.lessons.${id.replace(/[.-]/g, '_')}`
  return {
    ...fields,
    id: lessonId(id),
    titleKey: `${key}.title`,
    summaryKey: `${key}.summary`,
    steps: steps.map((step, index) => ({ ...step, titleKey: `${key}.steps.${index}.title`, bodyKey: `${key}.steps.${index}.body` }) as Step),
  }
}

export const LESSONS: readonly Lesson[] = [
  lesson('basics.layout', { group: 'basics', minutes: 2, requires: [], start: { name: 'tutorials' } }, [
    { kind: 'explain' },
    { kind: 'explain', anchor: 'nav.menu' },
    { kind: 'explain', anchor: 'nav.font-size' },
    { kind: 'explain', anchor: 'nav.account' },
    { kind: 'explain', anchor: 'nav.tutorials' },
  ]),
  lesson('basics.dashboard', { group: 'basics', minutes: 2, requires: ['teaching.dashboard.access', SESSION_READ], pageRoute: 'dashboard', start: { name: 'dashboard' } }, [
    { kind: 'explain', anchor: 'dashboard.next-class' },
    { kind: 'explain', anchor: 'dashboard.today' },
    { kind: 'explain', anchor: 'dashboard.pending' },
    { kind: 'action', anchor: 'dashboard.open-class', until: { on: 'route', name: 'session-details' } },
  ]),
  lesson('teaching.attendance', { group: 'teaching', minutes: 3, requires: [SESSION_READ, ...REPORT_EDIT], pageRoute: 'session-details', start: { name: 'session-details', params: { id: DEMO_IDS.session } } }, [
    { kind: 'explain', anchor: 'session.date-nav' },
    { kind: 'action', anchor: 'session.class-held', until: { on: 'request', method: 'PATCH', path: /^\/occurrences\/[^/]+$/ } },
    { kind: 'explain', anchor: 'session.teacher-attendance' },
    { kind: 'action', anchor: 'session.quick-attendance', until: REPORT_SAVE },
    { kind: 'explain', anchor: 'session.roster' },
  ]),
  lesson('teaching.report', { group: 'teaching', minutes: 4, requires: REPORT_EDIT, pageRoute: 'lesson-reports', start: { name: 'lesson-reports', params: { enrollmentId: DEMO_REPORT_ENROLLMENT } } }, [
    { kind: 'explain', anchor: 'reports.calendar' },
    { kind: 'explain', anchor: 'report.lesson' },
    { kind: 'explain', anchor: 'report.attendance' },
    { kind: 'action', anchor: 'report.content', until: REPORT_SAVE },
    { kind: 'explain', anchor: 'report.templates' },
  ]),
  lesson('teaching.report-ai', { group: 'teaching', minutes: 3, requires: REPORT_EDIT, start: { name: 'lesson-reports', params: { enrollmentId: DEMO_REPORT_ENROLLMENT } } }, [
    { kind: 'explain', anchor: 'report.content' },
    { kind: 'action', anchor: 'report.ai-open', until: { on: 'click' } },
    { kind: 'action', anchor: 'ai.acknowledge', until: { on: 'request', method: 'POST', path: /^\/ai\/report-assist\/notice\/acknowledge$/ } },
    { kind: 'action', anchor: 'ai.generate', until: { on: 'request', method: 'POST', path: /^\/ai\/report-assist\/reports\/[^/]+\/generations$/ } },
    { kind: 'action', anchor: 'ai.insert-all', until: { on: 'click' } },
    // The AI panel stays open over the report; closing it shows the inserted draft.
    { kind: 'action', anchor: 'ai.close', until: { on: 'click' } },
    { kind: 'explain', anchor: 'report.content' },
  ]),
  lesson('teaching.incomplete', { group: 'teaching', minutes: 2, requires: ['teaching.reports.access', ...REPORT_EDIT], pageRoute: 'incomplete-reports', start: { name: 'incomplete-reports' } }, [
    { kind: 'explain', anchor: 'incomplete.list' },
    { kind: 'explain', anchor: 'incomplete.search' },
    { kind: 'action', anchor: 'report.content', until: REPORT_SAVE },
    { kind: 'explain' },
  ]),
  lesson('basics.settings', { group: 'basics', minutes: 2, requires: [], pageRoute: 'settings', start: { name: 'settings' } }, [
    { kind: 'explain', anchor: 'settings.sections' },
    { kind: 'action', anchor: 'settings.profile', until: { on: 'request', method: 'PATCH', path: /^\/pages\/me\/person-profile$/ } },
    { kind: 'explain', anchor: 'settings.security' },
    { kind: 'explain', anchor: 'settings.timezone' },
    { kind: 'explain', anchor: 'settings.appearance' },
  ]),
  lesson('students.directory', { group: 'students', minutes: 3, requires: ['teaching.students.access', 'teaching.students.create'], pageRoute: 'students', start: { name: 'students' } }, [
    { kind: 'explain', anchor: 'students.search' },
    { kind: 'action', anchor: 'students.create', until: { on: 'click' } },
    { kind: 'action', anchor: 'students.create-form', until: { on: 'request', method: 'POST', path: /^\/students$/ } },
    { kind: 'action', anchor: 'students.profile', until: { on: 'route', name: 'student-profile' } },
    { kind: 'explain', anchor: 'student.enrollments' },
  ]),
  lesson('scheduling.classrooms', { group: 'scheduling', minutes: 2, requires: ['teaching.classrooms.access', SESSION_READ], pageRoute: 'classrooms', start: { name: 'classrooms' } }, [
    { kind: 'explain', anchor: 'classrooms.rooms' },
    { kind: 'action', anchor: 'classrooms.sessions-tab', until: { on: 'click' } },
    { kind: 'action', anchor: 'classrooms.open-session', until: { on: 'route', name: 'session-details' } },
    { kind: 'explain', anchor: 'session.header' },
  ]),
  lesson('scheduling.courses', { group: 'scheduling', minutes: 2, requires: ['teaching.courses.access', 'teaching.lessons.create'], requiresPlatform: ['teaching.lessons.create'], pageRoute: 'courses', start: { name: 'courses' } }, [
    { kind: 'action', anchor: 'courses.add-lesson', until: { on: 'click' } },
    { kind: 'action', anchor: 'courses.lesson-form', until: { on: 'request', method: 'POST', path: /^\/lessons$/ } },
    { kind: 'explain' },
  ]),
  lesson('scheduling.holidays', { group: 'scheduling', minutes: 2, requires: ['teaching.holidays.access', 'teaching.holidays.create'], pageRoute: 'holidays', start: { name: 'holidays' } }, [
    { kind: 'explain', anchor: 'holidays.list' },
    { kind: 'explain', anchor: 'holidays.tabs' },
    { kind: 'action', anchor: 'holidays.add', until: { on: 'click' } },
    { kind: 'action', anchor: 'holidays.form', until: { on: 'request', method: 'POST', path: /^\/holidays$/ } },
    { kind: 'explain' },
  ]),
  lesson('admin.teachers', { group: 'admin', minutes: 2, requires: ['teaching.teachers.list'], pageRoute: 'teachers', start: { name: 'teachers' } }, [
    { kind: 'explain', anchor: 'teachers.stats' },
    { kind: 'action', anchor: 'teachers.list', until: { on: 'click' } },
    { kind: 'explain', anchor: 'teachers.detail' },
  ]),
]

export const FIRST_LESSON = LESSONS[0]!.id

export function findLesson(id: string) {
  return LESSONS.find(item => item.id === id)
}
