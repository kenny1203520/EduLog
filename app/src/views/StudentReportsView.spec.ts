import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { flushPromises, mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import StudentReportsView from './StudentReportsView.vue'
import { ClassOccurrence } from '@/models/ClassOccurrence'
import { ReportQueryService } from '@/services/report/ReportQueryService'
import { OccurrenceReport } from '@/models/OccurrenceReport'
import { ReportCommandService } from '@/services/report/ReportCommandService'

const source = readFileSync(resolve(process.cwd(), 'src/views/StudentReportsView.vue'), 'utf8')
const panel = vi.hoisted(() => ({ value: false }))
const route = vi.hoisted(() => ({ params: {} as { enrollmentId?: string }, query: {} }))
vi.mock('@/composables/useExtensionPanel', () => ({ inExtensionPanel: () => panel.value, extensionPanelOrigin: () => null }))

vi.mock('vue-router', () => ({
    useRoute: () => route,
    useRouter: () => ({ back: vi.fn() })
}))

vi.mock('vue-i18n', () => ({
    createI18n: () => ({
        global: {
            locale: { value: 'en' },
            t: (key: string) => key
        }
    }),
    useI18n: () => ({
        locale: { value: 'en' },
        te: () => false,
        t: (key: string) => key
    })
}))


vi.mock('@/stores/useAuthStore', () => ({
    useAuthStore: () => ({ user: null })
}))

vi.mock('@/stores/usePreferencesStore', () => ({
    usePreferencesStore: () => ({
        locale: 'en',
        timeZone: 'UTC'
    })
}))

describe('StudentReportsView scheduled report filter', () => {
    it('keeps report identity paired through late responses and cancellation', async () => {
        const wrapper = mount(StudentReportsView, {
            global: {
                mocks: { $t: (key: string) => key },
                stubs: {
                    OccurrenceCalendar: true, ConfirmModal: true, UnscheduledReportDialog: true,
                    ReportEditor: {
                        name: 'ReportEditor', template: '<div />', props: ['enrollmentId', 'classOccurrenceId', 'reportId'],
                        methods: { saveNow: async () => true },
                    },
                },
            },
        })
        await flushPromises()
        const makeOccurrence = (id: string) => new ClassOccurrence({
            id, class_session_id: 'session', occurrence_date: '2026-11-01', status: 'scheduled',
        })
        const a = makeOccurrence('a')
        const b = makeOccurrence('b')
        const c = makeOccurrence('c')
        const report = (id: string) => new OccurrenceReport({ id: `report-${id}`, enrollment_id: 'enrollment',
            class_occurrence_id: id, version: 1 })
        const delayed = Promise.withResolvers<OccurrenceReport>()
        const load = vi.spyOn(ReportQueryService, 'getReport')
            .mockResolvedValueOnce(report('a')).mockReturnValueOnce(delayed.promise).mockResolvedValueOnce(report('a'))
        try {
            route.params.enrollmentId = 'enrollment'
            wrapper.vm.$.setupState.allReports = [{ class_occurrence_id: 'a' }, { class_occurrence_id: 'b' }]
            const calendar = wrapper.getComponent({ name: 'OccurrenceCalendar' })
            calendar.vm.$emit('select-occurrence', a)
            await flushPromises()
            const identity = () => {
                const editor = wrapper.getComponent({ name: 'ReportEditor' })
                return [editor.props('enrollmentId'), editor.props('classOccurrenceId'), editor.props('reportId')]
            }
            expect(identity()).toEqual(['enrollment', 'a', 'report-a'])
            calendar.vm.$emit('select-occurrence', b)
            await flushPromises()
            expect(identity()).toEqual(['enrollment', 'a', 'report-a'])
            calendar.vm.$emit('select-occurrence', a)
            await flushPromises()
            delayed.resolve(report('b'))
            await flushPromises()
            expect(identity()).toEqual(['enrollment', 'a', 'report-a'])
            calendar.vm.$emit('select-occurrence', c)
            await flushPromises()
            expect(identity()).toEqual(['enrollment', 'a', 'report-a'])
            wrapper.findAllComponents({ name: 'ConfirmModal' }).find(modal => modal.props('isOpen'))!.vm.$emit('close')
            await flushPromises()
            expect(identity()).toEqual(['enrollment', 'a', 'report-a'])
        } finally {
            delete route.params.enrollmentId
            load.mockRestore()
            wrapper.unmount()
        }
    })

    it('is enabled by default and can be toggled off and on', async () => {
        const wrapper = mount(StudentReportsView, {
            global: {
                mocks: {
                    $t: (key: string) => key
                },
                stubs: {
                    OccurrenceCalendar: true,
                    ReportEditor: true,
                    ConflictModal: true,
                    ConfirmModal: true,
                    KodingCodeCheckModal: true
                }
            }
        })
        await flushPromises()

        const listButton = wrapper.findAll('button').find(button => button.text().includes('common.list'))
        expect(listButton).toBeDefined()
        await listButton!.trigger('click')
        await flushPromises()

        const filterButton = wrapper.find('button[aria-pressed]')
        expect(filterButton.attributes('aria-pressed')).toBe('true')

        await filterButton.trigger('click')
        expect(filterButton.attributes('aria-pressed')).toBe('false')

        await filterButton.trigger('click')
        expect(filterButton.attributes('aria-pressed')).toBe('true')
    })

    it('selects existing reports in the list and deletes one or many, keeping failures selected', async () => {
        const wrapper = mount(StudentReportsView, {
            global: {
                mocks: { $t: (key: string) => key },
                stubs: { OccurrenceCalendar: true, ReportEditor: true, ConflictModal: true, ConfirmModal: true, KodingCodeCheckModal: true, UnscheduledReportDialog: true, SourceReportLink: true, PlacementBadge: true }
            }
        })
        await flushPromises()
        const remove = vi.spyOn(ReportCommandService, 'deleteReportAndRevertProgress')
            .mockImplementation(async id => { if (id === 'r2') throw new Error('PERMISSION_DENIED') })
        vi.spyOn(console, 'error').mockImplementation(() => {})
        try {
            await wrapper.findAll('button').find(button => button.text().includes('common.list'))!.trigger('click')
            await flushPromises()
            const state = wrapper.vm.$.setupState
            const report = (id: string, date: string) => ({ id, class_occurrence_id: `occ-${id}`, version: 1,
                attendance_status: 'present', class_occurrence: { occurrence_date: date } })
            state.allReports = [report('r1', '2026-11-01'), report('r2', '2026-11-08')]
            state.occurrences = [new ClassOccurrence({ id: 'placeholder', class_session_id: 'session', occurrence_date: '2026-11-15', status: 'scheduled' })]
            state.hideScheduledReports = false
            await flushPromises()
            const rows = () => wrapper.findAll('[data-testid="report-row"]')
            const openModal = () => wrapper.findAllComponents({ name: 'ConfirmModal' }).find(modal => modal.props('isOpen'))
            expect(rows()).toHaveLength(3)
            expect(wrapper.findAll('[data-testid="report-row-delete"]')).toHaveLength(2)

            // One report: the row's trash button.
            await wrapper.findAll('[data-testid="report-row-delete"]')[0].trigger('click')
            expect(state.pendingDeleteIds).toEqual(['r1'])
            openModal()!.vm.$emit('close')
            await flushPromises()
            expect(openModal()).toBeUndefined()

            // Selection mode: only existing reports get a checkbox, and a row click selects instead of opening it.
            await wrapper.get('[data-testid="report-list-select-toggle"]').trigger('click')
            expect(wrapper.findAll('[data-testid="report-select-checkbox"]')).toHaveLength(2)
            expect(wrapper.findAll('[data-testid="report-row-delete"]')).toHaveLength(0)
            await rows()[2].trigger('click')
            expect(state.viewMode).toBe('list')
            await rows()[0].trigger('click')
            expect(state.viewMode).toBe('list')
            expect([...state.selection.selected.value]).toEqual(['r1'])
            await wrapper.get('[data-testid="report-select-all"]').trigger('click')
            await wrapper.get('[data-testid="report-delete-selected"]').trigger('click')
            expect(state.pendingDeleteIds).toEqual(['r1', 'r2'])
            openModal()!.vm.$emit('confirm')
            await flushPromises()
            expect(remove.mock.calls.map(call => call[0])).toEqual(['r1', 'r2'])
            expect(state.selection.active.value).toBe(true)
            expect([...state.selection.selected.value]).toEqual(['r2'])
        } finally {
            vi.restoreAllMocks()
            wrapper.unmount()
        }
    })

    it('keeps the calendar on the selected report month and wraps class metadata', () => {
        expect(source).toContain(':model-value="selectedOccurrence?.occurrenceDate || null"')
        expect(source).toContain('grid-cols-1 gap-4 text-sm text-ink-muted sm:grid-cols-2')
        expect(source).toContain('break-words whitespace-normal font-medium text-ink')
        expect(source).not.toContain('font-medium truncate')
    })

    it('adds effective transfer targets without reports and excludes every active source', () => {
        expect(source).toContain('getEffectiveSingleLessonTransferTargets(enrollmentId)')
        expect(source).toContain('.filter(target => target.is_effective_target)')
        expect(source).toContain('target.is_effective_target && target.source_occurrence_id === occ.id')
        expect(source).toContain('isMissingTransferredOccurrence(occurrence.id)')
        expect(source).toContain('repairSingleLessonTransferReport')
    })

    it('never lets a failed or forbidden transfer-target lookup blank out the report list', () => {
        // getEffectiveSingleLessonTransferTargets is enrichment only (it overlays
        // active single-lesson transfers on the schedule); a RPC failure --
        // notably SINGLE_LESSON_TRANSFER_FORBIDDEN on an enrollment with no
        // transfer rows -- must never abort the whole occurrence load, since that
        // used to leave occurrences.value permanently empty while the incomplete-
        // reports banner (which reads allReports directly) still showed entries.
        const loadOccurrencesBody = source.slice(
            source.indexOf('async function loadOccurrences()'),
            source.indexOf('async function selectOccurrence(')
        )
        expect(loadOccurrencesBody).toContain('effectiveTransferTargets.value = await EnrollmentTransferQueryService.getEffectiveSingleLessonTransferTargets(enrollmentId)')
        expect(loadOccurrencesBody).toContain('effectiveTransferTargets.value = []')
        expect(loadOccurrencesBody).toContain("loadError.value = t('report.list_load_error')")
        // The transfer-targets call must be wrapped in its own try/catch, isolated
        // from the outer function-level catch that used to blank the whole list.
        const transferTargetsCallIndex = loadOccurrencesBody.indexOf(
            'effectiveTransferTargets.value = await EnrollmentTransferQueryService.getEffectiveSingleLessonTransferTargets(enrollmentId)'
        )
        const innerTryIndex = loadOccurrencesBody.lastIndexOf('try {', transferTargetsCallIndex)
        const innerCatchIndex = loadOccurrencesBody.indexOf('} catch (transferTargetsError) {', transferTargetsCallIndex)
        expect(innerTryIndex).toBeGreaterThanOrEqual(0)
        expect(innerCatchIndex).toBeGreaterThan(transferTargetsCallIndex)
    })

    it('shows every fetched report even when its occurrence is missing from the merged schedule', () => {
        // allReportDisplay used to be built by mapping occurrences.value only, so
        // any report whose class_occurrence_id had no matching entry there (e.g.
        // because occurrences.value was incomplete) was silently dropped even
        // though it existed in allReports.value.
        const allReportDisplayBody = source.slice(
            source.indexOf('const allReportDisplay = computed(() => {'),
            source.indexOf('const existingReportIds = computed(() => {')
        )
        expect(allReportDisplayBody).toContain('mergedOccurrenceIds.has(r.class_occurrence_id)')
        expect(allReportDisplayBody).toContain('const orphanReports = allReports.value')
        expect(allReportDisplayBody).toContain('[...mergedList, ...orphanReports, ...unscheduledRows]')
    })

    it('in the extension side panel shows only the lesson switcher and the editor area', async () => {
        panel.value = true
        try {
            const wrapper = mount(StudentReportsView, {
                global: {
                    mocks: { $t: (key: string) => key },
                    stubs: { OccurrenceCalendar: true, ReportEditor: true, ConflictModal: true, ConfirmModal: true, KodingCodeCheckModal: true, UnscheduledReportDialog: true, PanelOccurrenceBar: true }
                }
            })
            await flushPromises()
            expect(wrapper.find('panel-occurrence-bar-stub').exists()).toBe(true)
            expect(wrapper.findAll('button').some(button => button.text().includes('common.list'))).toBe(false)
            expect(wrapper.findAll('button').some(button => button.text().includes('common.back'))).toBe(false)
            expect(wrapper.find('occurrence-calendar-stub').exists()).toBe(false)
            expect(wrapper.classes()).toContain('p-3')
            wrapper.unmount()
        } finally { panel.value = false }
    })

    it('in the side panel opens scrolled to the editor, keeps 回填 at the bottom and passes compact to the editor', () => {
        expect(source).toContain("watch(() => [loading.value, selectedReport.value?.id] as const")
        expect(source).toContain("editorAnchor.value?.scrollIntoView?.({ block: 'start'")
        expect(source).toContain('v-if="sourceFillAvailable && panel" data-testid="source-fill"')
        expect(source).toContain('sticky bottom-0')
        expect(source).toContain(':show-manual-save="!panel" :compact="panel"')
        // Unscheduled reports are not loaded in the panel.
        expect(source).toContain('panel || !route.params.enrollmentId ? undefined')
    })

    it('the 回填 bar says how many site fields were filled and which need choosing there', () => {
        expect(source).toContain("{{ sourceFillStatus('hint_short') }}")
        expect(source).toContain("t('report.source_fill.sent_skipped', { count: result.applied, skipped: result.skipped })")
        expect(source).toContain("t('report.source_fill.sent_review')")
    })

    it('guards the historical class_session lookup against a missing joined session', () => {
        // ReportQueryService.getReportsWithDetails did not select class_session.id,
        // so occData.class_session.id was always undefined, and would throw a
        // TypeError (into the same swallow-all catch) if class_session were ever
        // null for a historical occurrence.
        expect(source).toContain('class_session_id: occData.class_session?.id')
    })
})
