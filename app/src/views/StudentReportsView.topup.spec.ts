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
    for (let offset = -7; offset <= 90; offset += 7) {
        const date = day(offset)
        if (date < DateUtils.formatLocalDate(start) || date > DateUtils.formatLocalDate(end)) continue
        if (!schedule.some(o => o.formatDate(o.occurrenceDate) === date)) added.push(lesson(offset))
    }
    schedule = [...schedule, ...added]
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
        expect([sessionId, DateUtils.formatLocalDate(start), DateUtils.formatLocalDate(end)]).toEqual(['session', day(-6), day(90)])
        expect(state(wrapper).occurrences.map(o => o.id)).toEqual(schedule.map(o => o.id))
        expect(state(wrapper).selectedOccurrence).toBe(selected)
        expect(state(wrapper).showCreateConfirm).toBe(false)
        expect(editorMounts).toBe(1)
    })

    it('does not run again on the next visit', async () => {
        mountView().unmount()
        await flushPromises()
        mountView()
        await flushPromises()
        mountView()
        await flushPromises()
        expect(generate).toHaveBeenCalledTimes(1)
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

    it('opens the lesson the link asked for once the top-up has created it', async () => {
        route.query = { date: day(0) }
        const wrapper = mountView()
        await flushPromises()
        expect(state(wrapper).requestedDateMissing).toBe(false)
        expect(state(wrapper).pendingOccurrence?.id).toBe('lesson-0')
    })

    it('does not move a user who picked another lesson while the requested one was created', async () => {
        route.query = { date: day(0) }
        const gate = Promise.withResolvers<void>()
        generate.mockImplementation(async (_session, start, end) => { await gate.promise; return weekly(start, end) })
        const wrapper = mountView()
        await flushPromises()
        expect(state(wrapper).requestedDateMissing).toBe(true)
        wrapper.getComponent({ name: 'OccurrenceCalendar' }).vm.$emit('select-occurrence', schedule[0])
        await flushPromises()
        gate.resolve()
        await flushPromises()
        expect(state(wrapper).occurrences.length).toBeGreaterThan(1)
        expect(state(wrapper).selectedOccurrence?.id).toBe('lesson--7')
        expect(state(wrapper).showCreateConfirm).toBe(false)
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
