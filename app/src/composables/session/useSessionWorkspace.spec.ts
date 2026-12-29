import { defineComponent, h, ref } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useSessionWorkspace } from './useSessionWorkspace'
import { ClassOccurrence } from '@/models/ClassOccurrence'
import { PageApiService } from '@/services/api/PageApiService'
import { apiV1Client } from '@/services/api/ApiV1Client'
import { HolidayQueryService } from '@/services/holiday/HolidayQueryService'
import { OccurrenceQueryService } from '@/services/occurrence/OccurrenceQueryService'
import { ReportQueryService } from '@/services/report/ReportQueryService'
import { ReportCommandService } from '@/services/report/ReportCommandService'
import { EnrollmentTransferQueryService } from '@/services/enrollment/EnrollmentTransferQueryService'
import { SessionService } from '@/services/session/SessionService'
import { DateUtils } from '@/utils/dateUtils'

vi.mock('vue-router', () => ({
    useRoute: () => ({ params: { id: 'session' }, query: {} }),
    useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
}))
vi.mock('vue-i18n', async importOriginal => ({ ...(await importOriginal<typeof import('vue-i18n')>()), useI18n: () => ({ t: (key: string) => key, locale: { value: 'en' } }) }))
vi.mock('@/composables/useFeedback', () => ({ useFeedback: () => ({ errorKey: vi.fn(), reportError: vi.fn(), success: vi.fn() }) }))
vi.mock('@/stores/useAuthStore', () => ({ useAuthStore: () => ({ user: { id: 'me' } }) }))
vi.mock('@/stores/usePreferencesStore', () => ({ usePreferencesStore: () => ({ locale: 'en', timeZone: 'UTC' }) }))
vi.mock('./useSessionRealtime', () => ({
    useSessionRealtime: () => ({ isRealtimeRefreshing: ref(false), realtimeRefreshError: ref(false), lastRealtimeUpdateAt: ref(null), startClassSessionRealtime: vi.fn() }),
}))

const today = DateUtils.formatLocalDate(DateUtils.todayDate('UTC'))
const lesson = new ClassOccurrence({ id: 'today', class_session_id: 'session', occurrence_date: today, status: 'scheduled' })

function open() {
    let workspace!: ReturnType<typeof useSessionWorkspace>
    mount(defineComponent({ setup() { workspace = useSessionWorkspace(ref(null)); return () => h('div') } }))
    return workspace
}

let range: ReturnType<typeof vi.spyOn<typeof OccurrenceQueryService, 'getOccurrencesByDateRange'>>
let load: ReturnType<typeof vi.spyOn<typeof PageApiService, 'getClassSessionWorkspace'>>

beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    load = vi.spyOn(PageApiService, 'getClassSessionWorkspace').mockResolvedValue({
        data: { session: { id: 'session', time_zone: 'UTC' }, enrollments: [], teachers: [] },
    } as never)
    vi.spyOn(apiV1Client, 'get').mockRejectedValue(new Error('capability unavailable'))
    range = vi.spyOn(OccurrenceQueryService, 'getOccurrencesByDateRange').mockResolvedValue([lesson])
    vi.spyOn(OccurrenceQueryService, 'getPreferredOccurrence').mockResolvedValue(lesson)
    vi.spyOn(OccurrenceQueryService, 'getOccurrenceNavigationState').mockResolvedValue({ previous: null, next: null })
    vi.spyOn(OccurrenceQueryService, 'getReportCompletionByDate').mockResolvedValue({})
    vi.spyOn(EnrollmentTransferQueryService, 'getClassRosterFlags').mockResolvedValue([])
    vi.spyOn(EnrollmentTransferQueryService, 'getOccurrenceLessonTransfers').mockResolvedValue([])
    vi.spyOn(HolidayQueryService, 'isHoliday').mockResolvedValue(false)
    vi.spyOn(ReportQueryService, 'getReportsByOccurrence').mockResolvedValue([])
    vi.spyOn(ReportCommandService, 'createReportsForOccurrence').mockResolvedValue([])
    vi.spyOn(SessionService, 'isScheduledOn').mockResolvedValue(false)
})
afterEach(() => { vi.restoreAllMocks() })

describe('class page first load', () => {
    it('asks for the permission without waiting for the workspace', async () => {
        load.mockReturnValue(new Promise(() => {}))
        open()
        await flushPromises()
        expect(apiV1Client.get).toHaveBeenCalledWith(expect.stringContaining('/rbac/capability?'))
    })

    it('loads the page but grants no attendance management when the permission check fails', async () => {
        const workspace = open()
        await flushPromises()
        expect(workspace.loading.value).toBe(false)
        expect(workspace.canEditTeacherAttendance({ user_id: 'someone-else' } as never)).toBe(false)
    })

    it('does not reload the range that already holds the preferred lesson', async () => {
        open()
        await flushPromises()
        expect(range).toHaveBeenCalledTimes(1)
    })
})
