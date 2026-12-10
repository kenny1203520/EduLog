/**
 * A source-site report kept on its enrollment because no class occurrence
 * matched it. The app lists it with the ordinary reports as "unscheduled".
 */
export interface EnrollmentHistoryReport {
  id: string; enrollment_id: string; report_date: string; version: number
  student_name?: string; course_name?: string; class_name?: string; updated_at: string
  identity_status: 'verified' | 'evidence_only'; linked_report_id: string | null
  source_key: string; source_admission_id: string; source_report_id?: string; external_link?: string | null
  content?: string | null; contact_notes?: string | null; class_notes?: string | null; attendance_status?: string | null
  absence_reason?: string | null
  is_completed?: boolean | null; class_participation?: number | null; classroom_behavior?: number | null
  lesson_id?: string | null; lesson_name?: string; progress_letter?: string | null
  source_fields: Array<{key: string;label: string;text: string}>
}
/** Fields a teacher can edit on an unscheduled report. */
export interface UnscheduledReportFields {
  lesson_id?: string | null; is_completed?: boolean | null; progress_letter?: string | null
  attendance_status?: 'present' | 'absent' | 'pending' | null; absence_reason?: string | null
  class_participation?: number | null; classroom_behavior?: number | null
  content?: string | null; contact_notes?: string | null; class_notes?: string | null; external_link?: string | null
}
export interface HistoryOccurrenceCandidate {
  id: string; class_session_id: string; occurrence_date: string; class_name: string
  start_time?: string; end_time?: string
}
export interface HistoryBindingPreview {
  conflicts: Array<{field: string; before: unknown; after: unknown}>
  patch: Record<string,unknown>; report_id?: string
}
