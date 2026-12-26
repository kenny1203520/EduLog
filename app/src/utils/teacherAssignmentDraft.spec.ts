import { describe, expect, it } from 'vitest'
import {
    assignmentIssues, assignmentsToSave, createAssignmentDrafts, draftState, isHistory, newAssignmentDraft
} from './teacherAssignmentDraft'

const today = '2026-10-10'
const saved = (teacher_id: string, effective_from: string, effective_to: string | null = null) =>
    ({ teacher_id, role_id: 'r', effective_from, effective_to })

describe('teacher assignment drafts', () => {
    it('orders once on load: current by start date, then history by end date', () => {
        const drafts = createAssignmentDrafts([saved('b', '2026-09-05'), saved('old', '2026-01-01', '2026-02-01'), saved('a', '2026-09-01')], today)
        expect(drafts.map(item => item.teacher_id)).toEqual(['a', 'b', 'old'])
        expect(new Set(drafts.map(item => item.key)).size).toBe(3)
    })

    it('keeps a row where it is when an edit ends it, until it is saved again', () => {
        const [row] = createAssignmentDrafts([saved('a', '2026-09-01')], today)
        row.effective_to = '2026-09-30'
        expect(isHistory(row, today)).toBe(false)
        expect(draftState(row, today)).toBe('ending')
    })

    it('says what removing will really do on the server', () => {
        const [started, future] = createAssignmentDrafts([saved('a', '2026-09-01'), saved('b', '2026-10-10')], today)
        started.removed = true
        future.removed = true
        expect(draftState(started, today)).toBe('removing_end')
        expect(draftState(future, today)).toBe('removing_delete')
    })

    it('blocks rows the save would drop, reject or overwrite, and only warns on overlap', () => {
        const blank = newAssignmentDraft('r', '2026-10-01')
        const [first] = createAssignmentDrafts([saved('a', '2026-09-01', '2026-12-31')], today)
        const same = { ...newAssignmentDraft('r', '2026-09-01'), teacher_id: 'a' }
        const overlap = { ...newAssignmentDraft('r', '2026-11-01'), teacher_id: 'a', effective_to: '2026-10-01' }
        const all = [first, blank, same, overlap]
        expect(assignmentIssues(blank, all, today).errors).toEqual(['teacher'])
        expect(assignmentIssues(same, all, today).errors).toEqual(['duplicate'])
        expect(assignmentIssues(overlap, all, today).errors).toEqual(['range'])
        const later = { ...newAssignmentDraft('r', '2026-11-01'), teacher_id: 'a' }
        expect(assignmentIssues(later, [first, later], today)).toEqual({ errors: [], warnings: ['overlap'] })
    })

    it('blocks turning one saved row into a copy of another', () => {
        const rows = createAssignmentDrafts([saved('a', '2026-09-01'), saved('b', '2026-09-01')], today)
        rows[1].teacher_id = 'a'
        expect(assignmentIssues(rows[1], rows, today).errors).toEqual(['duplicate'])
        expect(assignmentIssues(rows[0], rows, today).errors).toEqual([])
    })

    it('warns that moving the start of a started assignment keeps the old one', () => {
        const [row] = createAssignmentDrafts([saved('a', '2026-09-01')], today)
        row.effective_from = '2026-09-08'
        expect(assignmentIssues(row, [row], today).warnings).toEqual(['splits'])
    })

    it('saves only kept rows, with a blank end date as none', () => {
        const drafts = createAssignmentDrafts([saved('a', '2026-09-01'), saved('b', '2026-09-02')], today)
        drafts[0].effective_to = ''
        drafts[1].removed = true
        expect(assignmentsToSave(drafts)).toEqual([saved('a', '2026-09-01')])
    })
})
