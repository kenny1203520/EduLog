import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { StudentReportPageLoader, type StudentReportPageRequest } from './StudentReportPageLoader'
import { ClassOccurrence } from '@/models/ClassOccurrence'
import { CourseService } from '@/services/course/CourseService'
import { CourseCatalogService } from '@/services/course/CourseCatalogService'
import { ReportQueryService } from '@/services/report/ReportQueryService'
import { SuspensionService } from '@/services/suspension/SuspensionService'
import { EnrollmentTransferQueryService } from '@/services/enrollment/EnrollmentTransferQueryService'
import { OccurrenceQueryService } from '@/services/occurrence/OccurrenceQueryService'

const lesson = (id: string, session: string, date: string) =>
    new ClassOccurrence({ id, class_session_id: session, occurrence_date: date, status: 'scheduled' })
const reportIn = (id: string, session: string, date: string) => ({
    id: `report-${id}`, class_occurrence_id: id,
    class_occurrence: { occurrence_date: date, status: 'scheduled', class_session: { id: session } },
})
const request = (extra: Partial<StudentReportPageRequest> = {}): StudentReportPageRequest =>
    ({ stillWanted: () => true, onEnrollment: () => {}, ...extra })

let reports: ReturnType<typeof vi.spyOn<typeof ReportQueryService, 'getReportsWithDetails'>>
let targets: ReturnType<typeof vi.spyOn<typeof EnrollmentTransferQueryService, 'getEffectiveSingleLessonTransferTargets'>>
let range: ReturnType<typeof vi.spyOn<typeof OccurrenceQueryService, 'getOccurrencesByDateRange'>>

beforeEach(() => {
    vi.spyOn(CourseService, 'getEnrollmentById').mockResolvedValue({ id: 'e', classSessionId: 'now', courseId: 'c' } as never)
    vi.spyOn(CourseCatalogService, 'getLessonsByCourse').mockResolvedValue([])
    vi.spyOn(SuspensionService, 'getSuspensions').mockResolvedValue([])
    vi.spyOn(OccurrenceQueryService, 'getOccurrencesByIds').mockResolvedValue([])
    reports = vi.spyOn(ReportQueryService, 'getReportsWithDetails').mockResolvedValue([])
    targets = vi.spyOn(EnrollmentTransferQueryService, 'getEffectiveSingleLessonTransferTargets').mockResolvedValue([])
    range = vi.spyOn(OccurrenceQueryService, 'getOccurrencesByDateRange')
        .mockImplementation(async (_start, _end, ids) => ids![0] === 'now' ? [lesson('a', 'now', '2026-01-01'), lesson('b', 'now', '2026-01-08')] : [])
})
afterEach(() => { vi.restoreAllMocks() })

describe('StudentReportPageLoader', () => {
    it('requests the lists and the class schedule together', () => {
        vi.mocked(ReportQueryService.getReportsWithDetails).mockReturnValue(new Promise(() => {}))
        new StudentReportPageLoader().load('e', request())
        return vi.waitFor(() => {
            expect(range).toHaveBeenCalledTimes(1)
            expect(targets).toHaveBeenCalled()
            expect(SuspensionService.getSuspensions).toHaveBeenCalled()
            expect(CourseCatalogService.getLessonsByCourse).toHaveBeenCalled()
        })
    })

    it('reads other classes afterwards, and only when the reports name one', async () => {
        await new StudentReportPageLoader().load('e', request()).page
        expect(range.mock.calls.map(call => call[2])).toEqual([['now']])

        range.mockClear()
        range.mockImplementation(async (_start, _end, ids) => ids![0] === 'now'
            ? [lesson('a', 'now', '2026-01-01'), lesson('b', 'now', '2026-01-08'), lesson('c', 'asked', '2026-01-15')] : [])
        reports.mockResolvedValue([reportIn('old', 'before', '2025-12-01'), reportIn('a', 'now', '2026-01-01')])
        const page = await new StudentReportPageLoader().load('e', request({ requestedSessionId: 'asked' })).page
        expect(range.mock.calls.map(call => call[2])).toEqual([['now', 'asked'], ['before']])
        expect(page!.occurrences.map(o => o.id)).toEqual(['old', 'a', 'b', 'c'])
        expect([...page!.lessonDates]).toEqual(['2026-01-01', '2026-01-08'])
    })

    it('keeps a report whose lesson has no class joined', async () => {
        reports.mockResolvedValue([{ id: 'r', class_occurrence_id: 'x', class_occurrence: { occurrence_date: '2025-12-01', class_session: null } }])
        const page = await new StudentReportPageLoader().load('e', request()).page
        expect(page!.occurrences.map(o => o.id)).toEqual(['x', 'a', 'b'])
    })

    it('keeps the list when the transfer lookup fails', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => {})
        targets.mockRejectedValue(new Error('SINGLE_LESSON_TRANSFER_FORBIDDEN'))
        const page = await new StudentReportPageLoader().load('e', request()).page
        expect(page!.transferTargets).toEqual([])
        expect(page!.occurrences.map(o => o.id)).toEqual(['a', 'b'])
    })

    it('leaves out the source of an effective transfer', async () => {
        targets.mockResolvedValue([{ source_occurrence_id: 'a', target_occurrence_id: 't', is_effective_target: true } as never])
        const page = await new StudentReportPageLoader().load('e', request()).page
        expect(page!.occurrences.map(o => o.id)).toEqual(['b'])
    })

    it('gives nothing to a load that a later one replaced', async () => {
        const loader = new StudentReportPageLoader()
        const first = loader.load('e', request())
        const second = loader.load('e', request())
        expect(await first.page).toBeNull()
        expect(first.isLatest()).toBe(false)
        expect(await second.page).not.toBeNull()
    })

    it('gives nothing once the page is no longer wanted', async () => {
        const gate = Promise.withResolvers<never[]>()
        reports.mockReturnValue(gate.promise)
        let wanted = true
        const load = new StudentReportPageLoader().load('e', request({ stillWanted: () => wanted }))
        wanted = false
        gate.resolve([])
        expect(await load.page).toBeNull()
    })
})
