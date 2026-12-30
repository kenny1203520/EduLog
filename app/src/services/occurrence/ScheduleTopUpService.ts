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
    /** A day (YYYY-MM-DD) the page was asked to open that has no lesson yet. */
    missingDate?: string
    /** Lessons before this day (YYYY-MM-DD) are not returned. */
    visibleFrom?: string
}

/** Fills the dates a class schedule lacks. Existing lessons are never changed. */
export class ScheduleTopUpService {
    private static readonly HORIZON_DAYS = 90
    /** The report page shows lessons this far back. */
    private static readonly HISTORY_YEARS = 5
    private static readonly inFlight = new Map<string, Promise<ClassOccurrence[]>>()

    /**
     * The dates to check, or null when the enrollment starts beyond the horizon.
     * It always covers today onwards: one lesson created far ahead, by hand or by a
     * transfer, says nothing about the weeks before it. It starts earlier when the
     * lessons ended before today, when the class has none since the enrollment began,
     * or to reach a past date the page was asked to open.
     */
    static planRange(request: ScheduleTopUpRequest, now: Date): { start: Date; end: Date } | null {
        const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
        const oldest = new Date(now.getFullYear() - this.HISTORY_YEARS, now.getMonth(), now.getDate())
        const { lastLesson, missingDate, visibleFrom } = request
        const resume = lastLesson
            ? DateUtils.addDays(lastLesson, 1)
            : DateUtils.parseLocalDate(request.enrollmentStart?.slice(0, 10)) ?? today
        const starts = [lastLesson && resume > today ? today : resume]
        // Lessons before visibleFrom are not shown, so there is no point in creating them.
        if (missingDate && visibleFrom && missingDate >= visibleFrom.slice(0, 10)) starts.push(DateUtils.parseLocalDate(missingDate)!)
        const earliest = starts.reduce((first, date) => date < first ? date : first)
        const start = earliest < oldest ? oldest : earliest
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
        const { sessionId, visibleFrom } = request
        if (request.enrollmentStatus !== 'regular' || !sessionId) return []
        const range = this.planRange(request, new Date())
        if (!range) return []
        const key = `${sessionId}|${DateUtils.formatLocalDate(range.start)}`
        let run = this.inFlight.get(key)
        if (!run) {
            run = this.generate(sessionId, range.start, range.end).finally(() => this.inFlight.delete(key))
            this.inFlight.set(key, run)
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
