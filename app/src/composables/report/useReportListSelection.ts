import { computed, ref, watch, type Ref } from 'vue'
import { ReportCommandService } from '@/services/report/ReportCommandService'

/** A report-list row: only rows of an existing (scheduled) report can be selected or deleted. */
export interface SelectableReportRow {
    id: string | null
    unscheduledId: string | null
}

export interface DeleteReportsResult {
    deleted: string[]
    failed: string[]
}

/**
 * Selection and deletion for the student report list.
 * Selection only ever holds ids of rows currently shown, so a filter change or a reload drops the rest.
 */
export function useReportListSelection(rows: Ref<readonly SelectableReportRow[]>) {
    const active = ref(false)
    const selected = ref<Set<string>>(new Set())
    const deleting = ref(false)

    const deletableIds = computed(() => rows.value
        .filter(row => row.id && !row.unscheduledId)
        .map(row => row.id as string))
    const allSelected = computed(() =>
        deletableIds.value.length > 0 && deletableIds.value.every(id => selected.value.has(id)))

    watch(deletableIds, ids => {
        const visible = new Set(ids)
        const kept = [...selected.value].filter(id => visible.has(id))
        if (kept.length !== selected.value.size) selected.value = new Set(kept)
    })

    function isDeletable(row: SelectableReportRow): row is SelectableReportRow & { id: string } {
        return Boolean(row.id) && !row.unscheduledId
    }
    function isSelected(id: string) {
        return selected.value.has(id)
    }
    function toggle(id: string) {
        const next = new Set(selected.value)
        if (!next.delete(id)) next.add(id)
        selected.value = next
    }
    function toggleAll() {
        selected.value = allSelected.value ? new Set() : new Set(deletableIds.value)
    }
    function start() {
        active.value = true
    }
    function exit() {
        active.value = false
        selected.value = new Set()
    }

    /** Deletes one at a time: each delete reverts the enrollment's progress, so they must not interleave. */
    async function deleteReports(ids: readonly string[]): Promise<DeleteReportsResult> {
        const result: DeleteReportsResult = { deleted: [], failed: [] }
        deleting.value = true
        try {
            for (const id of ids) {
                try {
                    await ReportCommandService.deleteReportAndRevertProgress(id)
                    result.deleted.push(id)
                } catch (error) {
                    console.error('Failed to delete report', id, error)
                    result.failed.push(id)
                }
            }
        } finally {
            deleting.value = false
        }
        const next = new Set(selected.value)
        result.deleted.forEach(id => next.delete(id))
        selected.value = next
        return result
    }

    return { active, selected, deleting, deletableIds, allSelected, isDeletable, isSelected, toggle, toggleAll, start, exit, deleteReports }
}
