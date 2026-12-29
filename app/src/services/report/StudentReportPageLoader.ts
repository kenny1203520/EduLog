import { ClassOccurrence } from '@/models/ClassOccurrence'
import type { Enrollment } from '@/models/Enrollment'
import type { Lesson } from '@/models/Course'
import type { Suspension } from '@/models/Suspension'
import { CourseCatalogService } from '@/services/course/CourseCatalogService'
import { CourseService } from '@/services/course/CourseService'
import { EnrollmentTransferQueryService, type EffectiveSingleLessonTransferTarget } from '@/services/enrollment/EnrollmentTransferQueryService'
import { OccurrenceQueryService } from '@/services/occurrence/OccurrenceQueryService'
import { ReportQueryService } from '@/services/report/ReportQueryService'
import { SuspensionService } from '@/services/suspension/SuspensionService'

export interface StudentReportPage {
    enrollment: Enrollment
    lessons: Lesson[]
    /** Report rows with their occurrence and lesson, as the list shows them. */
    reports: any[]
    transferTargets: EffectiveSingleLessonTransferTarget[]
    suspensions: Suspension[]
    /** The merged schedule, oldest first. */
    occurrences: ClassOccurrence[]
    /** Last lesson of the enrollment's current class, for the schedule top-up. */
    lastClassLesson?: Date
    /** First day the class schedule is shown from (YYYY-MM-DD). */
    visibleFrom?: string
}

export interface StudentReportPageRequest {
    /** Another class the link asked for. */
    requestedSessionId?: string | null
    /** False once the page this load was started for is gone, such as after a route change. */
    stillWanted: () => boolean
    /** Called as soon as the enrollment is known, for the page header. */
    onEnrollment: (enrollment: Enrollment) => void
}

export interface StudentReportPageLoad {
    /** Null when the enrollment does not exist or the load is no longer current. */
    page: Promise<StudentReportPage | null>
    /** No later load has started. */
    isLatest: () => boolean
    /** Latest, and the page is still wanted: only then may the result be shown. */
    isCurrent: () => boolean
}

/**
 * Facade over everything the student's report page reads. One instance per page:
 * starting a load makes every earlier one stale.
 */
export class StudentReportPageLoader {
    private latest = 0

    /** Starts loading the page of an enrollment. `page` rejects when required data fails to load. */
    load(enrollmentId: string, request: StudentReportPageRequest): StudentReportPageLoad {
        const sequence = ++this.latest
        const isLatest = () => sequence === this.latest
        const isCurrent = () => isLatest() && request.stillWanted()
        return { page: this.read(enrollmentId, request, isCurrent), isLatest, isCurrent }
    }

    /** One lesson per id (the later entry wins), without moved or rescheduled lessons, oldest first. */
    static arrangeSchedule(
        lessons: ClassOccurrence[],
        reports: any[],
        transferTargets: EffectiveSingleLessonTransferTarget[],
    ): ClassOccurrence[] {
        const byId = new Map<string, ClassOccurrence>()
        lessons.forEach(o => {
            if (o.id) byId.set(o.id, o)
        })
        const moved = new Set<string>([
            ...reports.filter(r => r.absence_reason === 'rescheduled').map(r => r.class_occurrence_id),
            ...transferTargets.filter(target => target.is_effective_target).map(target => target.source_occurrence_id),
        ])
        return Array.from(byId.values())
            .filter(o => !moved.has(o.id!) && o.status !== 'rescheduled')
            .sort((a, b) => a.occurrenceDate.getTime() - b.occurrenceDate.getTime()
                || (a.effectiveStartTime || '').localeCompare(b.effectiveStartTime || ''))
    }

    private async read(
        enrollmentId: string,
        request: StudentReportPageRequest,
        isCurrent: () => boolean,
    ): Promise<StudentReportPage | null> {
        const enrollment = await CourseService.getEnrollmentById(enrollmentId)
        if (!enrollment || !isCurrent()) return null
        request.onEnrollment(enrollment)

        const sessionId = enrollment.classSessionId
        const firstSessions = new Set(sessionId ? [sessionId, ...(request.requestedSessionId ? [request.requestedSessionId] : [])] : [])
        const [lessons, reports, transferTargets, suspensions, classLessons] = await Promise.all([
            enrollment.courseId ? CourseCatalogService.getLessonsByCourse(enrollment.courseId) : [],
            ReportQueryService.getReportsWithDetails(enrollmentId),
            this.readTransferTargets(enrollmentId),
            enrollment.id ? SuspensionService.getSuspensions(enrollment.id) : [],
            this.readSchedule([...firstSessions]),
        ])
        if (!isCurrent()) return null

        const historical = reports.map(report => this.toOccurrence(report))
        // Classes the student has reports in but no longer attends.
        const otherSessions = sessionId
            ? [...new Set(historical.map(o => o.classSessionId).filter(id => id && !firstSessions.has(id)))]
            : []
        const [transferred, otherLessons] = await Promise.all([
            OccurrenceQueryService.getOccurrencesByIds(
                transferTargets.filter(target => target.is_effective_target).map(target => target.target_occurrence_id)
            ),
            this.readSchedule(otherSessions),
        ])
        if (!isCurrent()) return null

        const lastClassLesson = classLessons
            .filter(o => o.classSessionId === sessionId)
            .reduce<Date | undefined>((last, o) => !last || o.occurrenceDate > last ? o.occurrenceDate : last, undefined)
        const visibleFrom = sessionId ? this.visibleFrom(enrollment.startDate, historical) : undefined
        const schedule = [...classLessons, ...otherLessons]
            .filter(o => !visibleFrom || o.formatDate(o.occurrenceDate) >= visibleFrom)

        return {
            enrollment,
            lessons,
            reports,
            transferTargets,
            suspensions,
            // Report-based occurrences are confirmed attendance, so they come later and win.
            occurrences: StudentReportPageLoader.arrangeSchedule([...schedule, ...historical, ...transferred], reports, transferTargets),
            lastClassLesson,
            visibleFrom,
        }
    }

    /** Lessons of the given classes from five years back to one year ahead. */
    private async readSchedule(sessionIds: string[]): Promise<ClassOccurrence[]> {
        if (!sessionIds.length) return []
        const start = new Date()
        start.setFullYear(start.getFullYear() - 5)
        const end = new Date()
        end.setFullYear(end.getFullYear() + 1)
        return OccurrenceQueryService.getOccurrencesByDateRange(start, end, sessionIds)
    }

    /** Enrichment only: a failure here must never blank out the report list. */
    private async readTransferTargets(enrollmentId: string): Promise<EffectiveSingleLessonTransferTarget[]> {
        try {
            return await EnrollmentTransferQueryService.getEffectiveSingleLessonTransferTargets(enrollmentId)
        } catch (error) {
            console.error('Failed to load effective transfer targets:', error)
            return []
        }
    }

    /** The enrollment start, or the first report's date when that is earlier. */
    private visibleFrom(enrollmentStart: string | undefined, historical: ClassOccurrence[]): string | undefined {
        const first = historical
            .map(o => o.formatDate(o.occurrenceDate))
            .reduce<string | undefined>((earliest, date) => earliest === undefined || date < earliest ? date : earliest, undefined)
        return first && (!enrollmentStart || first < enrollmentStart) ? first : enrollmentStart
    }

    private toOccurrence(report: any): ClassOccurrence {
        const occData = report.class_occurrence || {}
        const occurrence = new ClassOccurrence({
            id: report.class_occurrence_id,
            class_session_id: occData.class_session?.id || occData.class_session_id,
            occurrence_date: occData.occurrence_date || '',
            status: occData.status || 'scheduled',
            original_start_time: occData.original_start_time || null,
            original_end_time: occData.original_end_time || null,
            actual_start_time: occData.actual_start_time || null,
            actual_end_time: occData.actual_end_time || null,
            notes: occData.notes || null,
            created_at: occData.created_at || report.created_at,
            updated_at: occData.updated_at || report.updated_at
        })
        if (occData.class_session) {
            occurrence.sessionName = occData.class_session.name
            if (occData.class_session.classroom) occurrence.classroomName = occData.class_session.classroom.name
        }
        return occurrence
    }
}
