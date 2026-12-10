import { lessonId, type ActionStep, type ExplainStep, type Lesson, type LessonGroup, type Step } from '../model'
import { DEMO_IDS, DEMO_REPORT_ENROLLMENT } from '../sandbox/demoSeed'

type StepShape = Omit<ExplainStep, 'titleKey' | 'bodyKey'> | Omit<ActionStep, 'titleKey' | 'bodyKey'>

/** Order of the groups in the tutorial centre. */
export const LESSON_GROUPS: readonly LessonGroup[] = ['basics', 'teaching', 'students', 'scheduling', 'admin']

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
  lesson('basics.layout', { group: 'basics', minutes: 2, start: { name: 'dashboard' } }, [
    { kind: 'explain' },
    { kind: 'explain', anchor: 'nav.menu' },
    { kind: 'explain', anchor: 'nav.font-size' },
    { kind: 'explain', anchor: 'nav.account' },
    { kind: 'explain', anchor: 'nav.tutorials' },
  ]),
  lesson('basics.dashboard', { group: 'basics', minutes: 2, capability: 'teaching.dashboard.access', pageRoute: 'dashboard', start: { name: 'dashboard' } }, [
    { kind: 'explain', anchor: 'dashboard.next-class' },
    { kind: 'explain', anchor: 'dashboard.today' },
    { kind: 'explain', anchor: 'dashboard.pending' },
    { kind: 'action', anchor: 'dashboard.open-class', until: { on: 'route', name: 'session-details' } },
  ]),
  lesson('teaching.attendance', { group: 'teaching', minutes: 3, pageRoute: 'session-details', start: { name: 'session-details', params: { id: DEMO_IDS.session } } }, [
    { kind: 'explain', anchor: 'session.date-nav' },
    { kind: 'action', anchor: 'session.class-held', until: { on: 'request', method: 'PATCH', path: /^\/occurrences\/[^/]+$/ } },
    { kind: 'explain', anchor: 'session.teacher-attendance' },
    { kind: 'action', anchor: 'session.quick-attendance', until: REPORT_SAVE },
    { kind: 'explain', anchor: 'session.roster' },
  ]),
  lesson('teaching.report', { group: 'teaching', minutes: 4, pageRoute: 'lesson-reports', start: { name: 'lesson-reports', params: { enrollmentId: DEMO_REPORT_ENROLLMENT } } }, [
    { kind: 'explain', anchor: 'reports.calendar' },
    { kind: 'explain', anchor: 'report.lesson' },
    { kind: 'explain', anchor: 'report.attendance' },
    { kind: 'action', anchor: 'report.content', until: REPORT_SAVE },
    { kind: 'explain', anchor: 'report.templates' },
  ]),
  lesson('teaching.report-ai', { group: 'teaching', minutes: 3, start: { name: 'lesson-reports', params: { enrollmentId: DEMO_REPORT_ENROLLMENT } } }, [
    { kind: 'explain', anchor: 'report.content' },
    { kind: 'action', anchor: 'report.ai-open', until: { on: 'click' } },
    { kind: 'action', anchor: 'ai.acknowledge', until: { on: 'request', method: 'POST', path: /^\/ai\/report-assist\/notice\/acknowledge$/ } },
    { kind: 'action', anchor: 'ai.generate', until: { on: 'request', method: 'POST', path: /^\/ai\/report-assist\/reports\/[^/]+\/generations$/ } },
    { kind: 'action', anchor: 'ai.insert-all', until: { on: 'click' } },
    // The AI panel stays open over the report; closing it shows the inserted draft.
    { kind: 'action', anchor: 'ai.close', until: { on: 'click' } },
    { kind: 'explain', anchor: 'report.content' },
  ]),
  lesson('teaching.incomplete', { group: 'teaching', minutes: 2, capability: 'teaching.reports.access', pageRoute: 'incomplete-reports', start: { name: 'incomplete-reports' } }, [
    { kind: 'explain', anchor: 'incomplete.list' },
    { kind: 'explain', anchor: 'incomplete.search' },
    { kind: 'action', anchor: 'report.content', until: REPORT_SAVE },
    { kind: 'explain' },
  ]),
]

export const FIRST_LESSON = LESSONS[0]!.id

export function findLesson(id: string) {
  return LESSONS.find(item => item.id === id)
}
