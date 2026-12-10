import { describe, expect, it } from 'vitest'
import type { KodingComparisonStudentDTO } from '@/services/koding/KodingComparisonService'
import { buildComparisonGroups, type KodingComparisonCandidate } from './kodingComparison'

const COURSE = 'course-python'

function enrollment(classId: string | null, className: string | null, courseId: string, courseName = 'Course') {
    return {
        id: `enrollment-${classId}-${courseId}`, status: 'regular', course_id: courseId, course_name: courseName,
        class_session_id: classId, class_session_name: className, classroom_name: 'Room', koding_admission_id: null
    }
}

const students: KodingComparisonStudentDTO[] = [
    { id: 'zoe', name: 'Zoe', enrollments: [enrollment('c-art', 'Art Tue', 'course-art', 'Art')], koding_accounts: [{ id: 'a1', username: 'oa-zoe' }] },
    { id: 'amy', name: 'Amy', enrollments: [enrollment('c-py', 'Python Mon', COURSE, 'Python')], koding_accounts: [] },
    { id: 'bob', name: 'Bob', enrollments: [enrollment('c-py', 'Python Mon', COURSE, 'Python'), enrollment('c-art', 'Art Tue', 'course-art', 'Art')], koding_accounts: [{ id: 'b1', username: 'oa-bob' }] },
    { id: 'cat', name: 'Cat', enrollments: [], koding_accounts: [{ id: 'c1', username: 'oa-cat' }] }
]

const teachers: KodingComparisonCandidate[] = [
    { key: 'teacher:t1', type: 'teacher', label: 'Teacher T', credentials: [{ id: 't1', username: 'oa-teacher' }] }
]

const summary = (groups: ReturnType<typeof buildComparisonGroups>) =>
    groups.map(group => [group.kind, group.label, group.sameCourse, group.candidates.map(candidate => candidate.label)])

describe('buildComparisonGroups', () => {
    it('lists teachers, same-course classes first, other classes, then students in no class', () => {
        expect(summary(buildComparisonGroups({ students, teachers, courseId: COURSE, locale: 'en' }))).toEqual([
            ['teachers', '', false, ['Teacher T']],
            ['class', 'Python Mon', true, ['Amy', 'Bob']],
            ['class', 'Art Tue', false, ['Bob', 'Zoe']],
            ['unassigned', '', false, ['Cat']]
        ])
    })

    it('keeps students without an Orange Apple account so the picker can show them disabled', () => {
        const groups = buildComparisonGroups({ students, teachers: [], courseId: COURSE })
        const amy = groups.flatMap(group => group.candidates).find(candidate => candidate.label === 'Amy')
        expect(amy?.credentials).toEqual([])
        const bob = groups.flatMap(group => group.candidates).find(candidate => candidate.label === 'Bob')
        expect(bob?.credentials).toEqual([{ id: 'b1', username: 'oa-bob' }])
    })

    it('searches names, usernames, class and course names', () => {
        expect(summary(buildComparisonGroups({ students, teachers, search: 'oa-zoe' }))).toEqual([
            ['class', 'Art Tue', false, ['Zoe']]
        ])
        expect(summary(buildComparisonGroups({ students, teachers, courseId: COURSE, search: 'python' }))).toEqual([
            ['class', 'Python Mon', true, ['Amy', 'Bob']]
        ])
        expect(summary(buildComparisonGroups({ students, teachers, search: ' TEACHER ' }))).toEqual([
            ['teachers', '', false, ['Teacher T']]
        ])
        expect(buildComparisonGroups({ students, teachers, search: 'nobody' })).toEqual([])
    })
})
