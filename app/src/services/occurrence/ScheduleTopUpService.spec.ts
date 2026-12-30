import { afterEach, describe, expect, it, vi } from 'vitest'
import { OccurrenceCommandService } from './OccurrenceCommandService'
import { OccurrenceQueryService } from './OccurrenceQueryService'
import { ScheduleTopUpService, type ScheduleTopUpRequest } from './ScheduleTopUpService'
import { ClassOccurrence } from '@/models/ClassOccurrence'
import { DateUtils } from '@/utils/dateUtils'

const now = new Date(2026, 0, 10, 15, 30)
const day = (offset: number) => DateUtils.addDays(new Date(2026, 0, 10), offset)
const iso = (offset: number) => DateUtils.formatLocalDate(day(offset))
const plan = (request: ScheduleTopUpRequest) => ScheduleTopUpService.planRange(request, now)

afterEach(() => { vi.restoreAllMocks() })

describe('ScheduleTopUpService.planRange', () => {
    const enrollmentStart = iso(-300)

    it('continues after the last lesson when the lessons ended before today', () => {
        expect(plan({ lastLesson: day(-200), enrollmentStart })).toEqual({ start: day(-199), end: day(90) })
        expect(plan({ lastLesson: day(-1), enrollmentStart })).toEqual({ start: day(0), end: day(90) })
    })

    it.each([0, 45, 70, 200])('still checks the weeks before a lesson %i days ahead', (offset) => {
        expect(plan({ lastLesson: day(offset), enrollmentStart })).toEqual({ start: day(0), end: day(90) })
    })

    it('starts a class without lessons at the enrollment start, at most five years back', () => {
        expect(plan({ enrollmentStart: iso(-60) })).toEqual({ start: day(-60), end: day(90) })
        expect(plan({ enrollmentStart: iso(14) })).toEqual({ start: day(14), end: day(90) })
        expect(plan({ enrollmentStart: '2001-01-01' })).toEqual({ start: new Date(2021, 0, 10), end: day(90) })
        expect(plan({})).toEqual({ start: day(0), end: day(90) })
        expect(plan({ enrollmentStart: iso(91) })).toBeNull()
    })

    it('reaches back to a missing date the page was asked for, unless it would not be shown', () => {
        const request = { lastLesson: day(20), enrollmentStart, visibleFrom: enrollmentStart }
        expect(plan({ ...request, missingDate: iso(-30) })).toEqual({ start: day(-30), end: day(90) })
        expect(plan({ ...request, missingDate: iso(-301) })).toEqual({ start: day(0), end: day(90) })
        expect(plan({ ...request, missingDate: iso(30) })).toEqual({ start: day(0), end: day(90) })
    })
})

describe('ScheduleTopUpService.topUp', () => {
    const lesson = (date: string) => new ClassOccurrence({ id: date, class_session_id: 'a', occurrence_date: date, status: 'scheduled' })
    const request = (sessionId: string) => ({ enrollmentStatus: 'regular', sessionId })

    it('keeps one run per class in flight and allows another after it ends', async () => {
        const first = Promise.withResolvers<ClassOccurrence[]>()
        const generate = vi.spyOn(OccurrenceCommandService, 'generateOccurrences')
            .mockReturnValueOnce(first.promise)
            .mockResolvedValue([])
        const read = vi.spyOn(OccurrenceQueryService, 'getOccurrencesByDateRange')
            .mockResolvedValue([lesson('2030-01-01'), lesson('2030-01-08')])
        const runs = [ScheduleTopUpService.topUp(request('a')), ScheduleTopUpService.topUp({ ...request('a'), visibleFrom: '2030-01-05' })]
        await ScheduleTopUpService.topUp(request('b'))
        expect(generate.mock.calls.map(call => call[0])).toEqual(['a', 'b'])
        first.resolve([{}] as ClassOccurrence[])
        expect((await Promise.all(runs)).map(lessons => lessons.map(o => o.id))).toEqual([['2030-01-01', '2030-01-08'], ['2030-01-08']])
        expect(read).toHaveBeenCalledTimes(1)
        await ScheduleTopUpService.topUp(request('a'))
        expect(generate).toHaveBeenCalledTimes(3)
    })

    it('asks for nothing unless the enrollment is regular and has a class', async () => {
        const generate = vi.spyOn(OccurrenceCommandService, 'generateOccurrences')
        await ScheduleTopUpService.topUp({ enrollmentStatus: 'completed', sessionId: 'a' })
        await ScheduleTopUpService.topUp({ enrollmentStatus: 'regular' })
        expect(generate).not.toHaveBeenCalled()
    })
})
