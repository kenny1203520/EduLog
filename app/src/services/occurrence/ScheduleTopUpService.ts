import { OccurrenceCommandService } from './OccurrenceCommandService'
import { OccurrenceQueryService } from './OccurrenceQueryService'
import type { ClassOccurrence } from '@/models/ClassOccurrence'
import { DateUtils } from '@/utils/dateUtils'

export interface ScheduleTopUpRequest {
    /** Status of the enrollment whose page is open; only a regular one is topped up. */
    enrollmentStatus?: string
    /** The enrollment's current class. */
    sessionId?: string | null
    /** Date of the last lesson that class already has. */
    lastLesson?: Date
    enrollmentStart?: string
    /** Lessons before this day (YYYY-MM-DD) are not returned. */
    visibleFrom?: string
}

/** Extends a class schedule that is about to run out. Existing lessons are never changed. */
export class ScheduleTopUpService {
    /** A class whose last lesson is nearer than this is topped up. */
    private static readonly THRESHOLD_DAYS = 60
    /** Top-ups reach this far; further than the threshold, so one run is enough. */
    private static readonly HORIZON_DAYS = 90
    private static readonly inFlight = new Map<string, Promise<ClassOccurrence[]>>()

    /**
     * The dates a schedule still needs, or null when it already reaches far enough.
     * Starts after the last lesson; a class without lessons starts today, or at the
     * enrollment start when that is later.
     */
    static planRange(lastLesson: Date | undefined, enrollmentStart: string | undefined, now: Date): { start: Date; end: Date } | null {
        const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
        if (lastLesson && lastLesson >= DateUtils.addDays(today, this.THRESHOLD_DAYS)) return null
        const enrolled = DateUtils.parseLocalDate(enrollmentStart?.slice(0, 10))
        const start = lastLesson ? DateUtils.addDays(lastLesson, 1) : enrolled && enrolled > today ? enrolled : today
        const end = DateUtils.addDays(today, this.HORIZON_DAYS)
        return start > end ? null : { start, end }
    }

    /**
     * Generates the missing lessons and resolves to the ones now in that range, or to
     * an empty list when nothing was needed or added. Callers asking for the same
     * class while a run is in flight share it.
     * @throws ApiV1Error when generating or reading the lessons fails.
     */
    static async topUp(request: ScheduleTopUpRequest): Promise<ClassOccurrence[]> {
        const { sessionId, visibleFrom } = request
        if (request.enrollmentStatus !== 'regular' || !sessionId) return []
        const range = this.planRange(request.lastLesson, request.enrollmentStart, new Date())
        if (!range) return []
        let run = this.inFlight.get(sessionId)
        if (!run) {
            run = this.generate(sessionId, range.start, range.end).finally(() => this.inFlight.delete(sessionId))
            this.inFlight.set(sessionId, run)
        }
        const lessons = await run
        return lessons.filter(o => !visibleFrom || o.formatDate(o.occurrenceDate) >= visibleFrom)
    }

    private static async generate(sessionId: string, start: Date, end: Date): Promise<ClassOccurrence[]> {
        const added = await OccurrenceCommandService.generateOccurrences(sessionId, start, end)
        // The created rows carry no class names, so read them back.
        return added.length ? OccurrenceQueryService.getOccurrencesByDateRange(start, end, [sessionId]) : []
    }
}
