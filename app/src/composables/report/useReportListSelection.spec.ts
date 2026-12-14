import { nextTick, ref } from 'vue'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useReportListSelection, type SelectableReportRow } from './useReportListSelection'
import { ReportCommandService } from '@/services/report/ReportCommandService'

const rows = (): SelectableReportRow[] => [
    { id: 'r1', unscheduledId: null },
    { id: null, unscheduledId: null },
    { id: 'r2', unscheduledId: null },
    { id: 'unscheduled:u1', unscheduledId: 'u1' },
]

afterEach(() => vi.restoreAllMocks())

describe('useReportListSelection', () => {
    it('only offers existing scheduled reports and selects all of them', () => {
        const selection = useReportListSelection(ref(rows()))
        expect(selection.deletableIds.value).toEqual(['r1', 'r2'])
        selection.toggleAll()
        expect([...selection.selected.value]).toEqual(['r1', 'r2'])
        expect(selection.allSelected.value).toBe(true)
        selection.toggleAll()
        expect(selection.selected.value.size).toBe(0)
    })

    it('toggles single rows and clears on exit', () => {
        const selection = useReportListSelection(ref(rows()))
        selection.start()
        selection.toggle('r1')
        expect(selection.isSelected('r1')).toBe(true)
        selection.toggle('r1')
        expect(selection.isSelected('r1')).toBe(false)
        selection.toggle('r2')
        selection.exit()
        expect(selection.active.value).toBe(false)
        expect(selection.selected.value.size).toBe(0)
    })

    it('drops selected ids that are no longer shown', async () => {
        const list = ref(rows())
        const selection = useReportListSelection(list)
        selection.toggleAll()
        list.value = list.value.filter(row => row.id !== 'r2')
        await nextTick()
        expect([...selection.selected.value]).toEqual(['r1'])
    })

    it('deletes one at a time and keeps failures selected', async () => {
        const calls: string[] = []
        let inFlight = 0
        vi.spyOn(ReportCommandService, 'deleteReportAndRevertProgress').mockImplementation(async id => {
            inFlight += 1
            expect(inFlight).toBe(1)
            calls.push(id)
            await Promise.resolve()
            inFlight -= 1
            if (id === 'r2') throw new Error('PERMISSION_DENIED')
        })
        vi.spyOn(console, 'error').mockImplementation(() => {})
        const selection = useReportListSelection(ref(rows()))
        selection.toggleAll()
        const result = await selection.deleteReports([...selection.selected.value])
        expect(calls).toEqual(['r1', 'r2'])
        expect(result).toEqual({ deleted: ['r1'], failed: ['r2'] })
        expect([...selection.selected.value]).toEqual(['r2'])
        expect(selection.deleting.value).toBe(false)
    })
})
