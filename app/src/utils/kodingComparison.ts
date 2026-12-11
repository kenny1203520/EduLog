import type { KodingCredential } from '@/utils/koding'
import type { KodingComparisonStudentDTO } from '@/services/koding/KodingComparisonService'

export interface KodingComparisonCandidate {
    key: string
    type: 'student' | 'teacher'
    label: string
    userId?: string | null
    courseIds?: string[]
    credentials: KodingCredential[]
}

export interface KodingComparisonGroup {
    key: string
    /** Class name; empty for the teacher and no-class groups, which the view labels. */
    label: string
    kind: 'teachers' | 'class' | 'unassigned'
    sameCourse: boolean
    candidates: KodingComparisonCandidate[]
}

interface StudentPlacement {
    candidate: KodingComparisonCandidate
    groupKey: string
    groupLabel: string
    sameCourse: boolean
}

export function toStudentCandidate(student: KodingComparisonStudentDTO): KodingComparisonCandidate {
    return {
        key: `student:${student.id}`,
        type: 'student',
        label: student.name,
        courseIds: Array.from(new Set(student.enrollments.map(enrollment => enrollment.course_id).filter((id): id is string => Boolean(id)))),
        credentials: student.koding_accounts.map(account => ({ id: account.id, username: account.username }))
    }
}

function matches(query: string, ...values: Array<string | null | undefined>): boolean {
    if (!query) return true
    return values.some(value => value?.toLocaleLowerCase().includes(query))
}

/**
 * Groups candidates for the comparison picker: teachers, then classes that
 * teach the target course, then the other classes, then students in no class.
 * A student in several classes appears under each of them.
 */
export function buildComparisonGroups(options: {
    students: KodingComparisonStudentDTO[]
    teachers: KodingComparisonCandidate[]
    courseId?: string | null
    search?: string
    locale?: string
}): KodingComparisonGroup[] {
    const query = options.search?.trim().toLocaleLowerCase() ?? ''
    const compare = (left: string, right: string) => left.localeCompare(right, options.locale)
    const usernames = (candidate: KodingComparisonCandidate) => candidate.credentials.map(credential => credential.username ?? '')

    const placements: StudentPlacement[] = []
    for (const student of options.students) {
        const candidate = toStudentCandidate(student)
        const classes = new Map<string, { label: string; sameCourse: boolean; searchText: string[] }>()
        for (const enrollment of student.enrollments) {
            if (!enrollment.class_session_id) continue
            const existing = classes.get(enrollment.class_session_id)
            const sameCourse = Boolean(options.courseId && enrollment.course_id === options.courseId)
            const label = enrollment.class_session_name || enrollment.classroom_name || ''
            classes.set(enrollment.class_session_id, {
                label,
                sameCourse: (existing?.sameCourse ?? false) || sameCourse,
                searchText: [...(existing?.searchText ?? []), label, enrollment.classroom_name ?? '', enrollment.course_name ?? '']
            })
        }
        const studentText = [candidate.label, ...usernames(candidate)]
        if (classes.size === 0) {
            if (matches(query, ...studentText, ...student.enrollments.map(enrollment => enrollment.course_name))) {
                placements.push({ candidate, groupKey: 'unassigned', groupLabel: '', sameCourse: false })
            }
            continue
        }
        for (const [classId, info] of classes) {
            if (!matches(query, ...studentText, ...info.searchText)) continue
            placements.push({ candidate, groupKey: `class:${classId}`, groupLabel: info.label, sameCourse: info.sameCourse })
        }
    }

    const classGroups = new Map<string, KodingComparisonGroup>()
    const unassigned: KodingComparisonGroup = { key: 'unassigned', label: '', kind: 'unassigned', sameCourse: false, candidates: [] }
    for (const placement of placements) {
        if (placement.groupKey === 'unassigned') {
            unassigned.candidates.push(placement.candidate)
            continue
        }
        const group = classGroups.get(placement.groupKey)
            ?? { key: placement.groupKey, label: placement.groupLabel, kind: 'class' as const, sameCourse: false, candidates: [] }
        group.sameCourse ||= placement.sameCourse
        group.candidates.push(placement.candidate)
        classGroups.set(placement.groupKey, group)
    }

    const teachers: KodingComparisonGroup = {
        key: 'teachers',
        label: '',
        kind: 'teachers',
        sameCourse: false,
        candidates: options.teachers.filter(teacher => matches(query, teacher.label, ...usernames(teacher)))
    }

    const byName = (left: KodingComparisonCandidate, right: KodingComparisonCandidate) => compare(left.label, right.label)
    const classes = [...classGroups.values()].sort((left, right) =>
        Number(right.sameCourse) - Number(left.sameCourse) || compare(left.label, right.label)
    )
    return [teachers, ...classes, unassigned]
        .map(group => ({ ...group, candidates: [...group.candidates].sort(byName) }))
        .filter(group => group.candidates.length > 0)
}
