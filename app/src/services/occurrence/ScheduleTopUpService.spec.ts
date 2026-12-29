import { afterEach, describe, expect, it, vi } from 'vitest'
import { OccurrenceCommandService } from './OccurrenceCommandService'
import { OccurrenceQueryService } from './OccurrenceQueryService'
import { ScheduleTopUpService } from './ScheduleTopUpService'
import { ClassOccurrence } from '@/models/ClassOccurrence'
import { DateUtils } from '@/utils/dateUtils'

const now = new Date(2026, 0, 10, 15, 30)
const day = (offset: number) => DateUtils.addDays(new Date(2026, 0, 10), offset)
const plan = (last: Date | undefined, start?: string) => ScheduleTopUpService.planRange(last, start, now)

afterEach(() => { vi.restoreAllMocks() })

describe('ScheduleTopUpService.planRange', () => {
    it('continues after the last lesson when it is less than 60 days ahead', () => {
        expect(plan(day(59), '2025-01-01')).toEqual({ start: day(60), end: day(90) })
        expect(plan(day(-200), '2025-01-01')).toEqual({ start: day(-199), end: day(90) })
    })

    it('does nothing once the schedule reaches 60 days ahead', () => {
        expect(plan(day(60), '2025-01-01')).toBeNull()
    })

    it('starts a class without lessons at the later of today and the enrollment start', () => {
        expect(plan(undefined, '2025-01-01')).toEqual({ start: day(0), end: day(90) })
        expect(plan(undefined, DateUtils.formatLocalDate(day(14)))).toEqual({ start: day(14), end: day(90) })
        expect(plan(undefined)).toEqual({ start: day(0), end: day(90) })
        expect(plan(undefined, DateUtils.formatLocalDate(day(91)))).toBeNull()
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
