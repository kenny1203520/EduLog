import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { OccurrenceCommandService } from './OccurrenceCommandService'
import { OccurrenceQueryService } from './OccurrenceQueryService'
import { ScheduleTopUpService } from './ScheduleTopUpService'
import { ClassOccurrence } from '@/models/ClassOccurrence'
import { DateUtils } from '@/utils/dateUtils'

const now = new Date(2026, 0, 10, 15, 30)
const day = (offset: number) => DateUtils.addDays(new Date(2026, 0, 10), offset)
const iso = (offset: number) => DateUtils.formatLocalDate(day(offset))
const plan = (visibleFrom?: string) => ScheduleTopUpService.planRange(visibleFrom, now)

beforeEach(() => { vi.useFakeTimers({ toFake: ['Date'], now }) })
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks() })

describe('ScheduleTopUpService.planRange', () => {
    it('covers everything the page shows, up to 90 days ahead', () => {
        expect(plan(iso(-60))).toEqual({ start: day(-60), end: day(90) })
        expect(plan(iso(14))).toEqual({ start: day(14), end: day(90) })
        expect(plan()).toEqual({ start: day(0), end: day(90) })
    })

    it('goes back five years at most and needs nothing beyond the horizon', () => {
        expect(plan('2001-01-01')).toEqual({ start: new Date(2021, 0, 10), end: day(90) })
        expect(plan(iso(91))).toBeNull()
    })
})

describe('ScheduleTopUpService.topUp', () => {
    const lesson = (date: string) => new ClassOccurrence({ id: date, class_session_id: 'a', occurrence_date: date, status: 'scheduled' })
    const request = (sessionId: string) => ({ enrollmentStatus: 'regular', sessionId, visibleFrom: iso(0) })

    it('names the dates that already have a lesson', async () => {
        const generate = vi.spyOn(OccurrenceCommandService, 'generateOccurrences').mockResolvedValue([])
        const lessonDates = new Set([iso(7)])
        await ScheduleTopUpService.topUp({ ...request('a'), lessonDates })
        expect(generate.mock.calls[0]![3]).toEqual({ skipExistingDates: lessonDates })
    })

    it('shares a run for the same dates of a class and allows another after it ends', async () => {
        const first = Promise.withResolvers<ClassOccurrence[]>()
        const generate = vi.spyOn(OccurrenceCommandService, 'generateOccurrences')
            .mockReturnValueOnce(first.promise)
            .mockResolvedValue([])
        const read = vi.spyOn(OccurrenceQueryService, 'getOccurrencesByDateRange').mockResolvedValue([lesson(iso(1)), lesson(iso(8))])
        const runs = [ScheduleTopUpService.topUp(request('a')), ScheduleTopUpService.topUp(request('a'))]
        await ScheduleTopUpService.topUp(request('b'))
        await ScheduleTopUpService.topUp({ ...request('a'), visibleFrom: iso(-30) })
        expect(generate.mock.calls.map(call => [call[0], call[1]])).toEqual([['a', day(0)], ['b', day(0)], ['a', day(-30)]])
        first.resolve([{}] as ClassOccurrence[])
        expect((await Promise.all(runs)).map(lessons => lessons.map(o => o.id))).toEqual([[iso(1), iso(8)], [iso(1), iso(8)]])
        expect(read).toHaveBeenCalledTimes(1)
        await ScheduleTopUpService.topUp(request('a'))
        expect(generate).toHaveBeenCalledTimes(4)
    })

    it('asks for nothing unless the enrollment is regular and has a class', async () => {
        const generate = vi.spyOn(OccurrenceCommandService, 'generateOccurrences')
        await ScheduleTopUpService.topUp({ enrollmentStatus: 'completed', sessionId: 'a' })
        await ScheduleTopUpService.topUp({ enrollmentStatus: 'regular' })
        expect(generate).not.toHaveBeenCalled()
    })
})
