import { OccurrenceCommandService } from './OccurrenceCommandService'
import { OccurrenceQueryService } from './OccurrenceQueryService'
import type { ClassOccurrence } from '@/models/ClassOccurrence'
import { DateUtils } from '@/utils/dateUtils'

export interface ScheduleTopUpRequest {
    /** Status of the enrollment whose page is open; only a regular one is topped up. */
    enrollmentStatus?: string
    /** The enrollment's current class. */
    sessionId?: string | null
    /** Days (YYYY-MM-DD) on which that class already has a lesson. */
    lessonDates?: Set<string>
    /** First day (YYYY-MM-DD) the page shows lessons from. */
    visibleFrom?: string
}

/** Fills the dates a class schedule lacks. Existing lessons are never changed. */
export class ScheduleTopUpService {
    private static readonly HORIZON_DAYS = 90
    /** The report page shows lessons this far back. */
    private static readonly HISTORY_YEARS = 5
    private static readonly inFlight = new Map<string, Promise<ClassOccurrence[]>>()

    /**
     * The dates to check: everything the page shows, up to the horizon. Null when that
     * starts beyond the horizon. The last lesson is no guide to where gaps begin: one
     * created by hand or by a transfer says nothing about the weeks before it.
     */
    static planRange(visibleFrom: string | undefined, now: Date): { start: Date; end: Date } | null {
        const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
        const oldest = new Date(now.getFullYear() - this.HISTORY_YEARS, now.getMonth(), now.getDate())
        const shown = DateUtils.parseLocalDate(visibleFrom?.slice(0, 10)) ?? today
        const start = shown < oldest ? oldest : shown
        const end = DateUtils.addDays(today, this.HORIZON_DAYS)
        return start > end ? null : { start, end }
    }

    /**
     * Generates the missing lessons and resolves to the ones now in that range, or to
     * an empty list when nothing was needed or added. Callers asking for the same
     * dates of a class while a run is in flight share it.
     * @throws ApiV1Error when generating or reading the lessons fails.
     */
    static async topUp(request: ScheduleTopUpRequest): Promise<ClassOccurrence[]> {
        const { sessionId } = request
        if (request.enrollmentStatus !== 'regular' || !sessionId) return []
        const range = this.planRange(request.visibleFrom, new Date())
        if (!range) return []
        const key = `${sessionId}|${DateUtils.formatLocalDate(range.start)}`
        let run = this.inFlight.get(key)
        if (!run) {
            run = this.generate(sessionId, range.start, range.end, request.lessonDates).finally(() => this.inFlight.delete(key))
            this.inFlight.set(key, run)
        }
        return run
    }

    private static async generate(sessionId: string, start: Date, end: Date, skipExistingDates?: Set<string>): Promise<ClassOccurrence[]> {
        const added = await OccurrenceCommandService.generateOccurrences(sessionId, start, end, { skipExistingDates })
        // The created rows carry no class names, so read them back.
        return added.length ? OccurrenceQueryService.getOccurrencesByDateRange(start, end, [sessionId]) : []
    }
}
