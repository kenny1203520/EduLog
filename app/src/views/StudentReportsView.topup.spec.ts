import { defineComponent, h, onMounted } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import StudentReportsView from './StudentReportsView.vue'
import { ClassOccurrence } from '@/models/ClassOccurrence'
import { OccurrenceReport } from '@/models/OccurrenceReport'
import { CourseService } from '@/services/course/CourseService'
import { CourseCatalogService } from '@/services/course/CourseCatalogService'
import { ReportQueryService } from '@/services/report/ReportQueryService'
import { SuspensionService } from '@/services/suspension/SuspensionService'
import { EnrollmentTransferQueryService } from '@/services/enrollment/EnrollmentTransferQueryService'
import { EnrollmentHistoryService } from '@/services/enrollment/EnrollmentHistoryService'
import { OccurrenceQueryService } from '@/services/occurrence/OccurrenceQueryService'
import { OccurrenceCommandService } from '@/services/occurrence/OccurrenceCommandService'
import { DateUtils } from '@/utils/dateUtils'

const route = vi.hoisted(() => ({ params: { enrollmentId: 'enrollment' }, query: {} as Record<string, string> }))
vi.mock('vue-router', () => ({ useRoute: () => route, useRouter: () => ({ back: vi.fn() }) }))
vi.mock('vue-i18n', () => ({
    createI18n: () => ({ global: { locale: { value: 'en' }, t: (key: string) => key } }),
    useI18n: () => ({ locale: { value: 'en' }, te: () => false, t: (key: string) => key }),
}))
vi.mock('@/stores/useAuthStore', () => ({ useAuthStore: () => ({ user: null }) }))
vi.mock('@/stores/usePreferencesStore', () => ({ usePreferencesStore: () => ({ locale: 'en', timeZone: 'UTC' }) }))

const now = new Date()
const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
const day = (offset: number) => DateUtils.formatLocalDate(DateUtils.addDays(today, offset))
const lesson = (offset: number) => new ClassOccurrence({
    id: `lesson-${offset}`, class_session_id: 'session', occurrence_date: day(offset), status: 'scheduled',
})

/** A weekly class: generating adds the missing weekly lessons, as the API does. */
let schedule: ClassOccurrence[] = []
function weekly(start: Date, end: Date) {
    const added: ClassOccurrence[] = []
    for (let offset = -28; offset <= 90; offset += 7) {
        const date = day(offset)
        if (date < DateUtils.formatLocalDate(start) || date > DateUtils.formatLocalDate(end)) continue
        if (!schedule.some(o => o.formatDate(o.occurrenceDate) === date)) added.push(lesson(offset))
    }
    schedule = [...schedule, ...added].sort((a, b) => a.occurrenceDate.getTime() - b.occurrenceDate.getTime())
    return added
}

let editorMounts = 0
const ReportEditor = defineComponent({
    name: 'ReportEditor',
    setup(_, { expose }) {
        onMounted(() => editorMounts++)
        expose({ saveNow: async () => true })
        return () => h('div')
    },
})
const mountView = () => mount(StudentReportsView, {
    global: {
        mocks: { $t: (key: string) => key },
        stubs: { ReportEditor, OccurrenceCalendar: true, ConflictModal: true, ConfirmModal: true, KodingCodeCheckModal: true, UnscheduledReportDialog: true },
    },
})

let generate: ReturnType<typeof vi.spyOn<typeof OccurrenceCommandService, 'generateOccurrences'>>
let range: ReturnType<typeof vi.spyOn<typeof OccurrenceQueryService, 'getOccurrencesByDateRange'>>
let enrollment: Record<string, unknown>

beforeEach(() => {
    route.params.enrollmentId = 'enrollment'
    route.query = {}
    editorMounts = 0
    schedule = [lesson(-7)]
    enrollment = { id: 'enrollment', status: 'regular', classSessionId: 'session', startDate: day(-30) }
    vi.spyOn(CourseService, 'getEnrollmentById').mockImplementation(async () => enrollment as never)
    vi.spyOn(CourseCatalogService, 'getLessonsByCourse').mockResolvedValue([])
    vi.spyOn(SuspensionService, 'getSuspensions').mockResolvedValue([])
    vi.spyOn(EnrollmentTransferQueryService, 'getEffectiveSingleLessonTransferTargets').mockResolvedValue([])
    vi.spyOn(EnrollmentHistoryService, 'listAll').mockResolvedValue([])
    vi.spyOn(ReportQueryService, 'getReportsWithDetails').mockResolvedValue([{
        id: 'report', class_occurrence_id: 'lesson--7', attendance_status: 'present',
        class_occurrence: { occurrence_date: day(-7), status: 'scheduled', class_session: { id: 'session' } },
    }])
    vi.spyOn(ReportQueryService, 'getReport').mockResolvedValue(new OccurrenceReport({
        id: 'report', enrollment_id: 'enrollment', class_occurrence_id: 'lesson--7', version: 1,
    }))
    range = vi.spyOn(OccurrenceQueryService, 'getOccurrencesByDateRange').mockImplementation(async (start, end) =>
        schedule.filter(o => o.occurrenceDate >= DateUtils.parseLocalDate(DateUtils.formatLocalDate(start))! && o.occurrenceDate <= end))
    generate = vi.spyOn(OccurrenceCommandService, 'generateOccurrences').mockImplementation(async (_session, start, end) => weekly(start, end))
})
afterEach(() => { vi.restoreAllMocks() })

const state = (wrapper: ReturnType<typeof mountView>) => wrapper.vm.$.setupState as {
    occurrences: ClassOccurrence[]; selectedOccurrence: ClassOccurrence | null
    loading: boolean; loadError: string | null; showCreateConfirm: boolean
    pendingOccurrence: ClassOccurrence | null; requestedDateMissing: boolean
}

describe('StudentReportsView schedule top-up', () => {
    it('shows the page first, then adds the new lessons without touching the selection or editor', async () => {
        const gate = Promise.withResolvers<void>()
        generate.mockImplementation(async (_session, start, end) => { await gate.promise; return weekly(start, end) })
        const wrapper = mountView()
        await flushPromises()
        expect(state(wrapper).loading).toBe(false)
        expect(state(wrapper).occurrences).toHaveLength(1)
        const selected = state(wrapper).selectedOccurrence
        expect(selected?.id).toBe('lesson--7')

        gate.resolve()
        await flushPromises()
        const [sessionId, start, end] = generate.mock.calls[0]!
        expect([sessionId, DateUtils.formatLocalDate(start), DateUtils.formatLocalDate(end)]).toEqual(['session', day(-30), day(90)])
        expect(generate.mock.calls[0]![3]).toEqual({ skipExistingDates: new Set([day(-7)]) })
        expect(state(wrapper).occurrences.map(o => o.id)).toEqual(schedule.map(o => o.id))
        expect(state(wrapper).selectedOccurrence).toBe(selected)
        expect(state(wrapper).showCreateConfirm).toBe(false)
        expect(editorMounts).toBe(1)
    })

    it('adds nothing on the next visit', async () => {
        mountView()
        await flushPromises()
        const complete = schedule
        range.mockClear()
        mountView()
        await flushPromises()
        expect(schedule).toEqual(complete)
        expect(range).toHaveBeenCalledTimes(1)
    })

    it('fills every gap since the enrollment began, whatever lessons exist', async () => {
        schedule = [lesson(-7), lesson(0), lesson(70)]
        const wrapper = mountView()
        await flushPromises()
        expect(state(wrapper).occurrences.map(o => o.id)).toEqual(
            [-28, -21, -14, -7, 0, 7, 14, 21, 28, 35, 42, 49, 56, 63, 70, 77, 84].map(offset => `lesson-${offset}`))
    })

    it('does not refetch when nothing was generated', async () => {
        generate.mockResolvedValue([])
        mountView()
        await flushPromises()
        expect(generate).toHaveBeenCalledTimes(1)
        expect(range).toHaveBeenCalledTimes(1)
    })

    it('keeps the page usable when the top-up fails', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => {})
        generate.mockRejectedValue(new Error('PERMISSION_DENIED'))
        const wrapper = mountView()
        await flushPromises()
        expect(state(wrapper).loadError).toBeNull()
        expect(state(wrapper).occurrences.map(o => o.id)).toEqual(['lesson--7'])
        expect(state(wrapper).selectedOccurrence?.id).toBe('lesson--7')
    })

    it('drops the result when the route changed while generating', async () => {
        const gate = Promise.withResolvers<void>()
        generate.mockImplementation(async (_session, start, end) => { await gate.promise; return weekly(start, end) })
        const wrapper = mountView()
        await flushPromises()
        route.params.enrollmentId = 'other'
        gate.resolve()
        await flushPromises()
        expect(state(wrapper).occurrences).toHaveLength(1)
    })

    it.each([[[-28]], [[-28, 70]]])('waits for the current lesson when the schedule lapsed (lessons at %j)', async (offsets) => {
        schedule = offsets.map(lesson)
        vi.mocked(ReportQueryService.getReportsWithDetails).mockResolvedValue([])
        const gate = Promise.withResolvers<void>()
        generate.mockImplementation(async (_session, start, end) => { await gate.promise; return weekly(start, end) })
        const wrapper = mountView()
        await flushPromises()
        expect(state(wrapper).occurrences).toHaveLength(offsets.length)
        expect(state(wrapper).showCreateConfirm).toBe(false)
        gate.resolve()
        await flushPromises()
        expect(state(wrapper).pendingOccurrence?.id).toBe('lesson-0')
    })

    it('stops waiting when there is still no lesson to select', async () => {
        schedule = []
        vi.mocked(ReportQueryService.getReportsWithDetails).mockResolvedValue([])
        generate.mockResolvedValue([])
        const wrapper = mountView()
        await flushPromises()
        expect(state(wrapper).occurrences).toEqual([])
        expect(wrapper.find('[data-testid="report-loading"]').exists()).toBe(false)
    })

    describe('when the link asks for a date without a lesson', () => {
        let gate: PromiseWithResolvers<void>
        beforeEach(() => {
            route.query = { date: day(0) }
            gate = Promise.withResolvers<void>()
            generate.mockImplementation(async (_session, start, end) => { await gate.promise; return weekly(start, end) })
        })

        it.each(['has', 'lacks'])('waits for that lesson when the previous one %s a report', async (previous) => {
            if (previous === 'lacks') vi.mocked(ReportQueryService.getReportsWithDetails).mockResolvedValue([])
            const wrapper = mountView()
            await flushPromises()
            expect(state(wrapper).loading).toBe(false)
            expect(state(wrapper).occurrences).toHaveLength(1)
            expect([state(wrapper).selectedOccurrence, state(wrapper).pendingOccurrence]).toEqual([null, null])
            expect(wrapper.find('[data-testid="report-loading"]').exists()).toBe(true)
            gate.resolve()
            await flushPromises()
            expect(state(wrapper).pendingOccurrence?.id).toBe('lesson-0')
            expect(state(wrapper).requestedDateMissing).toBe(false)
            expect(wrapper.find('[data-testid="report-loading"]').exists()).toBe(false)
        })

        it('opens a missing lesson in the past', async () => {
            route.query = { date: day(-14) }
            gate.resolve()
            const wrapper = mountView()
            await flushPromises()
            expect(state(wrapper).pendingOccurrence?.id).toBe('lesson--14')
        })

        it.each(['day without class', 'failure'])('opens the nearest lesson after a %s', async (outcome) => {
            vi.spyOn(console, 'error').mockImplementation(() => {})
            if (outcome === 'failure') gate.reject(new Error('PERMISSION_DENIED'))
            else { route.query = { date: day(-6) }; schedule = [lesson(-7)]; generate.mockResolvedValue([]) }
            const wrapper = mountView()
            await flushPromises()
            expect(state(wrapper).selectedOccurrence?.id).toBe('lesson--7')
            expect(state(wrapper).requestedDateMissing).toBe(true)
            expect(wrapper.find('[data-testid="report-loading"]').exists()).toBe(false)
        })

        it('selects nothing when the route changed meanwhile', async () => {
            vi.mocked(ReportQueryService.getReportsWithDetails).mockResolvedValue([])
            const wrapper = mountView()
            await flushPromises()
            route.params.enrollmentId = 'other'
            gate.resolve()
            await flushPromises()
            expect([state(wrapper).selectedOccurrence, state(wrapper).pendingOccurrence]).toEqual([null, null])
        })

        it('does not move a user who picked another lesson meanwhile', async () => {
            const wrapper = mountView()
            await flushPromises()
            wrapper.getComponent({ name: 'OccurrenceCalendar' }).vm.$emit('select-occurrence', schedule[0])
            await flushPromises()
            gate.resolve()
            await flushPromises()
            expect(state(wrapper).occurrences.length).toBeGreaterThan(1)
            expect(state(wrapper).selectedOccurrence?.id).toBe('lesson--7')
            expect(state(wrapper).requestedDateMissing).toBe(false)
            expect(state(wrapper).showCreateConfirm).toBe(false)
            expect(wrapper.find('[data-testid="report-loading"]').exists()).toBe(false)
        })
    })

    it('selects a lesson when the class had none before the top-up', async () => {
        schedule = []
        vi.mocked(ReportQueryService.getReportsWithDetails).mockResolvedValue([])
        const wrapper = mountView()
        await flushPromises()
        expect(state(wrapper).pendingOccurrence?.id).toBe('lesson-0')
    })

    it('leaves the schedule of an enrollment that is not regular alone', async () => {
        enrollment.status = 'completed'
        mountView()
        await flushPromises()
        expect(generate).not.toHaveBeenCalled()
    })
})

describe('StudentReportsView loading', () => {
    it('shows the list while the selected report is still on its way', async () => {
        generate.mockResolvedValue([])
        const pending = Promise.withResolvers<OccurrenceReport>()
        vi.mocked(ReportQueryService.getReport).mockReturnValue(pending.promise)
        const wrapper = mountView()
        await flushPromises()
        expect(state(wrapper).loading).toBe(false)
        expect(state(wrapper).occurrences).toHaveLength(1)
        expect(wrapper.find('[data-testid="report-loading"]').exists()).toBe(true)

        pending.resolve(new OccurrenceReport({ id: 'report', enrollment_id: 'enrollment', class_occurrence_id: 'lesson--7', version: 1 }))
        await flushPromises()
        expect(wrapper.find('[data-testid="report-loading"]').exists()).toBe(false)
        expect(editorMounts).toBe(1)
    })

    it('drops a page that arrives after the route changed', async () => {
        const reports = Promise.withResolvers<never[]>()
        vi.mocked(ReportQueryService.getReportsWithDetails).mockReturnValue(reports.promise)
        const wrapper = mountView()
        await flushPromises()
        route.params.enrollmentId = 'other'
        reports.resolve([])
        await flushPromises()
        expect(state(wrapper).occurrences).toEqual([])
        expect(state(wrapper).loading).toBe(false)
        expect(generate).not.toHaveBeenCalled()
    })
})
