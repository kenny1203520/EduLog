import { describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { ref } from 'vue'
import UnscheduledReportDialog from './UnscheduledReportDialog.vue'
import type { EnrollmentHistoryReport } from '@/models/EnrollmentHistoryReport'

const feedback = vi.hoisted(() => ({ success: vi.fn(), reportError: vi.fn() }))
vi.mock('vue-i18n', () => ({ useI18n: () => ({ t: (key: string) => key }) }))
vi.mock('@/composables/useFeedback', () => ({ useFeedback: () => feedback }))

const report = {
    id: 'history', enrollment_id: 'enrollment', report_date: '2026-11-15', version: 2, identity_status: 'verified',
    linked_report_id: null, source_key: 'report:1', source_admission_id: '1', updated_at: '', source_fields: [],
    attendance_status: 'present', content: 'source comment', class_participation: 4, classroom_behavior: 5,
    external_link: 'https://corp.orangeapple.co/dt_admissions/1/reports/1/edit',
} as EnrollmentHistoryReport

function controller(overrides: Record<string, unknown> = {}) {
    return {
        rows: ref([report]), save: vi.fn().mockResolvedValue(report), choose: vi.fn(), bind: vi.fn().mockResolvedValue(false),
        candidates: ref([]), candidateCursor: ref(null), occurrence: ref(''), preview: ref(null), conflicts: ref([]),
        overwrite: ref([]), includeInternal: ref(false), binding: ref(false), bindMessage: ref(null), ...overrides,
    }
}
const mountDialog = (reports: ReturnType<typeof controller>) => mount(UnscheduledReportDialog, {
    props: { report, reports: reports as any, lessons: [{ id: 'lesson-1', sequence: 1, title: 'Loops' }] },
    global: { mocks: { $t: (key: string) => key }, stubs: { AppDialog: { template: '<div><slot /><slot name="footer" /></div>' }, RatingInput: true } },
})

describe('UnscheduledReportDialog', () => {
    it('saves every teaching field of the report, keeping its source link', async () => {
        const reports = controller()
        const wrapper = mountDialog(reports)
        await wrapper.get('textarea').setValue('teacher comment')
        await wrapper.get('[data-testid="unscheduled-report-form"]').trigger('submit')
        await flushPromises()
        expect(reports.save).toHaveBeenCalledWith(report, expect.objectContaining({
            attendance_status: 'present', content: 'teacher comment', class_participation: 4, classroom_behavior: 5,
            external_link: 'https://corp.orangeapple.co/dt_admissions/1/reports/1/edit', lesson_id: null, absence_reason: null,
        }))
        expect(feedback.success).toHaveBeenCalledWith('report.unscheduled.saved')
        expect(wrapper.emitted('close')).toHaveLength(1)
    })

    it('finds lessons and assigns the report after a difference check', async () => {
        const reports = controller({ occurrence: ref('occurrence'), preview: ref({ conflicts: [], patch: {} }), bind: vi.fn().mockResolvedValue(true) })
        const wrapper = mountDialog(reports)
        await wrapper.get('[data-testid="unscheduled-find-occurrences"]').trigger('click')
        expect(reports.choose).toHaveBeenCalledWith(report)
        await wrapper.get('[data-testid="unscheduled-assign"]').trigger('click')
        await flushPromises()
        expect(reports.bind).toHaveBeenCalledWith(true)
        expect(wrapper.emitted('assigned')).toHaveLength(1)
    })
})
