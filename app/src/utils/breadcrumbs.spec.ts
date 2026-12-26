import { describe, expect, it } from 'vitest'
import { breadcrumbTrail } from './breadcrumbs'

const names = (items: ReturnType<typeof breadcrumbTrail>) => items.map(item => item.text || item.labelKey)

describe('breadcrumbTrail', () => {
    it('places a lesson report under its student, whatever the way in', () => {
        const items = breadcrumbTrail('lesson-reports', { enrollmentId: 'e1' }, { studentId: 's1', studentName: 'Amy', courseName: 'Scratch' })
        expect(names(items)).toEqual(['nav.students', 'Amy', 'nav.historical_reports', 'Scratch'])
        expect(items[1].to).toEqual({ name: 'student-profile', params: { id: 's1' } })
        expect(items[2].to).toEqual({ name: 'student-all-reports', params: { id: 's1' } })
    })

    it('keeps a parent and a generic name before the page has loaded', () => {
        expect(names(breadcrumbTrail('lesson-reports', { enrollmentId: 'e1' }, {}))).toEqual(['nav.students', 'nav.report_editor'])
        expect(names(breadcrumbTrail('session-details', { id: 'c1' }, {}))).toEqual(['nav.classrooms', 'nav.session_details'])
    })

    it('has none on a first-level page', () => {
        for (const route of ['dashboard', 'students', 'classrooms', 'settings', 'about']) expect(breadcrumbTrail(route, {}, {})).toEqual([])
    })
})
