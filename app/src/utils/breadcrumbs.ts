import type { RouteLocationNamedRaw } from 'vue-router'

/** What only the open page knows: its parents' ids and the names to show. */
export interface CrumbContext {
    studentId?: string
    studentName?: string
    courseName?: string
    sessionName?: string
}

export interface Crumb {
    /** A loaded name; `labelKey` stands in until it arrives, and offline. */
    text?: string
    labelKey: string
    to: RouteLocationNamedRaw
}

const crumb = (labelKey: string, to: RouteLocationNamedRaw, text?: string): Crumb => ({ labelKey, to, text })

/**
 * The fixed place of a page in the site, whatever the way in. Pages one level
 * deep have no trail; the last crumb is the page itself.
 */
export function breadcrumbTrail(route: string, params: Record<string, string | string[]>, context: CrumbContext): Crumb[] {
    const students = crumb('nav.students', { name: 'students' })
    const student = (id: string) => crumb('nav.student_profile', { name: 'student-profile', params: { id } }, context.studentName)
    const history = (id: string) => crumb('nav.historical_reports', { name: 'student-all-reports', params: { id } })
    switch (route) {
        case 'student-profile':
            return [students, student(String(params.id))]
        case 'student-all-reports':
            return [students, student(String(params.id)), history(String(params.id))]
        case 'lesson-reports': {
            const report = crumb('nav.report_editor', { name: 'lesson-reports', params: { enrollmentId: params.enrollmentId } }, context.courseName)
            return context.studentId ? [students, student(context.studentId), history(context.studentId), report] : [students, report]
        }
        case 'session-details':
            return [crumb('nav.classrooms', { name: 'classrooms' }), crumb('nav.session_details', { name: 'session-details', params: { id: params.id } }, context.sessionName)]
        case 'changelog':
            return [crumb('nav.about', { name: 'about' }), crumb('about.changelog', { name: 'changelog' })]
        default:
            return []
    }
}
