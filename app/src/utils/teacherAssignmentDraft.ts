import { partitionTeacherAssignments } from '@/utils/teacherAssignmentHistory'

export interface TeacherAssignmentValue {
    teacher_id: string
    role_id: string
    effective_from: string
    effective_to?: string | null
}

/**
 * A row being edited. `key` never changes and `saved` is the value on the server,
 * so typing in a row cannot move it, rebuild it or send it to the history tab.
 */
export interface TeacherAssignmentDraft extends TeacherAssignmentValue {
    key: number
    saved?: TeacherAssignmentValue
    removed?: boolean
}

export type DraftState = 'new' | 'active' | 'scheduled' | 'ended' | 'ending' | 'removing_end' | 'removing_delete'
export type DraftError = 'teacher' | 'start' | 'range' | 'duplicate'
export type DraftWarning = 'overlap' | 'splits'

let nextKey = 0

export function newAssignmentDraft(role_id: string, effective_from: string): TeacherAssignmentDraft {
    return { key: ++nextKey, teacher_id: '', role_id, effective_from, effective_to: null }
}

/** The one place rows are ordered: when they are read from the server. */
export function createAssignmentDrafts(values: TeacherAssignmentValue[], today: string): TeacherAssignmentDraft[] {
    const { currentAndUpcoming, past } = partitionTeacherAssignments(values, today)
    return [...currentAndUpcoming, ...past].map(({ config }) => ({ ...config, key: ++nextKey, saved: { ...config } }))
}

const endedBefore = (value: TeacherAssignmentValue, today: string) => Boolean(value.effective_to && value.effective_to < today)

export function isHistory(draft: TeacherAssignmentDraft, today: string) {
    return Boolean(draft.saved && endedBefore(draft.saved, today))
}

export function draftState(draft: TeacherAssignmentDraft, today: string): DraftState {
    // The server keeps a started assignment and ends it yesterday; anything later is deleted.
    if (draft.removed) return draft.saved && draft.saved.effective_from < today ? 'removing_end' : 'removing_delete'
    if (isHistory(draft, today)) return 'ended'
    if (endedBefore(draft, today)) return 'ending'
    if (!draft.saved) return 'new'
    return draft.effective_from > today ? 'scheduled' : 'active'
}

export function assignmentIssues(draft: TeacherAssignmentDraft, all: TeacherAssignmentDraft[], today: string) {
    const errors: DraftError[] = []
    const warnings: DraftWarning[] = []
    if (draft.removed) return { errors, warnings }
    if (!draft.teacher_id) errors.push('teacher')
    if (!draft.effective_from) errors.push('start')
    else if (draft.effective_to && draft.effective_to < draft.effective_from) errors.push('range')

    const others = all.filter(other => other.key !== draft.key && !other.removed && draft.teacher_id && other.teacher_id === draft.teacher_id)
    // Two rows for one teacher and start date are one record on the server: the later one wins.
    if (others.some(other => other.effective_from === draft.effective_from)) {
        // Report it on the added row only, so the saved one is not blamed.
        if (draft.saved?.teacher_id !== draft.teacher_id || draft.saved?.effective_from !== draft.effective_from) errors.push('duplicate')
    } else if (!errors.length && others.some(other => (!other.effective_to || other.effective_to >= draft.effective_from)
        && (!draft.effective_to || draft.effective_to >= other.effective_from))) {
        warnings.push('overlap')
    }

    const saved = draft.saved
    if (saved && saved.effective_from < today && !endedBefore(saved, today)
        && (saved.teacher_id !== draft.teacher_id || saved.effective_from !== draft.effective_from)) warnings.push('splits')
    return { errors, warnings }
}

export function assignmentsToSave(drafts: TeacherAssignmentDraft[]): TeacherAssignmentValue[] {
    return drafts.filter(draft => !draft.removed && draft.teacher_id).map(draft => ({
        teacher_id: draft.teacher_id,
        role_id: draft.role_id,
        effective_from: draft.effective_from,
        effective_to: draft.effective_to || null
    }))
}
