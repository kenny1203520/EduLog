-- The reference panel filtered occurrence_reports by lesson under row security.
-- jsonb containment is not leakproof, so the read policy ran on every report
-- before the lesson was looked at, and the query passed the statement timeout
-- as reports grew. This picks the reports that have the lesson first, then
-- applies the same access rules to those only, once per class where it can.
CREATE FUNCTION public.reference_report_page(
  p_lesson_id uuid,
  p_exclude_report_id uuid,
  p_classroom_id uuid,
  p_class_session_id uuid,
  p_search text,
  p_ascending boolean,
  p_limit integer,
  p_offset integer
) RETURNS TABLE(report_ids uuid[], total bigint)
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path TO 'pg_catalog', 'public'
AS $$
  WITH candidate AS MATERIALIZED (
    SELECT report.id, occurrence.class_session_id, occurrence.occurrence_date
    FROM public.occurrence_reports report
    JOIN public.class_occurrences occurrence ON occurrence.id = report.class_occurrence_id
    JOIN public.class_sessions session ON session.id = occurrence.class_session_id
    WHERE auth.uid() IS NOT NULL
      AND (report.lesson_entries @> jsonb_build_array(jsonb_build_object('lesson_id', p_lesson_id))
        OR (report.lesson_entries = '[]'::jsonb AND report.lesson_id = p_lesson_id))
      AND report.content <> ''
      AND (p_exclude_report_id IS NULL OR report.id <> p_exclude_report_id)
      AND (p_classroom_id IS NULL OR session.classroom_id = p_classroom_id)
      AND (p_class_session_id IS NULL OR session.id = p_class_session_id)
      AND (p_search IS NULL OR report.content ILIKE '%' || p_search || '%')
  ), class_access AS MATERIALIZED (
    SELECT session.id,
      public.has_teaching_permission(auth.uid(), 'teaching.reports.read', session.teaching_id, session.classroom_id, session.id)
      OR public.has_teaching_permission(auth.uid(), 'teaching.reports.list', session.teaching_id, session.classroom_id, session.id) AS reads_reports
    FROM public.class_sessions session
    WHERE session.id IN (SELECT class_session_id FROM candidate)
      AND (public.can_access_class_session(session.id, 'teaching.occurrences.read')
        OR public.can_access_class_session(session.id, 'teaching.occurrences.list'))
  ), visible AS MATERIALIZED (
    SELECT candidate.id, candidate.occurrence_date
    FROM candidate
    JOIN class_access ON class_access.id = candidate.class_session_id
    WHERE class_access.reads_reports OR public.can_access_occurrence_report(candidate.id)
  ), page AS (
    SELECT visible.id, row_number() OVER (ORDER BY
      CASE WHEN p_ascending THEN visible.occurrence_date END ASC,
      CASE WHEN NOT p_ascending THEN visible.occurrence_date END DESC,
      CASE WHEN p_ascending THEN visible.id END ASC,
      CASE WHEN NOT p_ascending THEN visible.id END DESC) AS position
    FROM visible
  )
  SELECT
    ARRAY(SELECT page.id FROM page
      WHERE page.position > p_offset AND page.position <= p_offset + LEAST(p_limit, 100)
      ORDER BY page.position),
    (SELECT count(*) FROM visible);
$$;

REVOKE ALL ON FUNCTION public.reference_report_page(uuid, uuid, uuid, uuid, text, boolean, integer, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.reference_report_page(uuid, uuid, uuid, uuid, text, boolean, integer, integer) TO authenticated, service_role;
