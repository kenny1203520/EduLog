-- Lists class occurrences dated on a holiday that applies to their class but
-- marked as conducted. Read-only: it changes nothing.
--
-- Run it after deploying the fix that stops report pages from regenerating
-- existing occurrences, for example:
--
--   docker compose exec -T db psql -U postgres -d postgres \
--     < supabase/utils/find-overwritten-occurrences.sql
--
-- The rows are candidates, not proof. A class can really have been held on a
-- holiday, or someone can have marked it as conducted on purpose. Check each
-- row before correcting it. Signals that point to an overwrite:
--   updated_at          later than holiday_updated_at
--   holiday_reports     reports still marked absent because of the holiday
--
-- Scope, as in server/src/routes/rest/holidayRouter.ts: only closures (teacher
-- leave does not mark classes); a holiday naming no classroom and no class
-- applies to every class; otherwise naming the class or its classroom is enough.
\set ON_ERROR_STOP on
BEGIN;
SET TRANSACTION READ ONLY;

SELECT occurrence.occurrence_date,
       classroom.name AS classroom,
       session.name AS class_session,
       occurrence.status,
       occurrence.updated_at,
       string_agg(COALESCE(holiday.name, holiday.id::text), ', ' ORDER BY holiday.start_date) AS holidays,
       max(holiday.updated_at) AS holiday_updated_at,
       (SELECT count(*) FROM public.occurrence_reports report
        WHERE report.class_occurrence_id = occurrence.id
          AND report.attendance_status = 'absent' AND report.absence_reason = 'holiday') AS holiday_reports,
       occurrence.id AS class_occurrence_id
FROM public.class_occurrences occurrence
JOIN public.class_sessions session ON session.id = occurrence.class_session_id
LEFT JOIN public.classrooms classroom ON classroom.id = session.classroom_id
JOIN public.holidays holiday
  ON holiday.kind = 'closure'
 AND occurrence.occurrence_date BETWEEN holiday.start_date AND holiday.end_date
 AND (
   (COALESCE(cardinality(holiday.classroom_ids), 0) = 0 AND COALESCE(cardinality(holiday.class_session_ids), 0) = 0)
   OR session.id = ANY (holiday.class_session_ids)
   OR session.classroom_id = ANY (holiday.classroom_ids)
 )
WHERE occurrence.is_conducted
GROUP BY occurrence.id, classroom.name, session.name
ORDER BY occurrence.occurrence_date, classroom.name, session.name;

ROLLBACK;
