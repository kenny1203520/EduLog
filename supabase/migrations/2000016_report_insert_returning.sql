-- Creating a report returned "new row violates row-level security policy" for
-- everyone except administrators. INSERT ... RETURNING also applies the read
-- policy to the new row, and "Canonical reports read" looked the report up by its
-- own id, which the statement cannot see yet. It now starts from the lesson the
-- row names, which already exists. For a stored report both give the same class,
-- so who can see which report does not change. Can be applied again.

-- Past the RLS of class_occurrences, because reading reports does not require
-- reading occurrences. In private, which PostgREST does not expose.
CREATE OR REPLACE FUNCTION private.occurrence_class_session_id(p_class_occurrence_id uuid) RETURNS uuid
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public', 'pg_temp'
    AS $$
  SELECT occurrence.class_session_id FROM public.class_occurrences occurrence
  WHERE occurrence.id = p_class_occurrence_id;
$$;

-- can_access_report for a lesson instead of a stored report. An unknown lesson
-- gives false; can_access_class_session would check a NULL class system-wide.
CREATE OR REPLACE FUNCTION private.can_access_occurrence_class(p_class_occurrence_id uuid, p_permission_key text) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public', 'pg_temp'
    AS $$
  SELECT p_permission_key IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.class_occurrences occurrence
    JOIN public.class_sessions session ON session.id = occurrence.class_session_id
    WHERE occurrence.id = p_class_occurrence_id
      AND public.has_teaching_permission(auth.uid(), p_permission_key, session.teaching_id, session.classroom_id, session.id)
  );
$$;

REVOKE ALL ON FUNCTION private.occurrence_class_session_id(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION private.can_access_occurrence_class(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.occurrence_class_session_id(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION private.can_access_occurrence_class(uuid, text) TO authenticated;

-- Give up waiting for the table after two seconds and try again, as in 2000014:
-- a queued ALTER POLICY would stall every later reader.
DO $$
BEGIN
  FOR attempt IN 1..30 LOOP
    BEGIN
      SET LOCAL lock_timeout = '2s';
      LOCK TABLE public.occurrence_reports IN ACCESS EXCLUSIVE MODE;
      RETURN;
    EXCEPTION WHEN lock_not_available OR deadlock_detected THEN
      PERFORM pg_sleep(0.5);
    END;
  END LOOP;
  RAISE EXCEPTION 'occurrence_reports stayed in use; stop the API and run the migration again';
END;
$$;

-- "x = ANY (NULL)" is NULL, so COALESCE checks row by row only when the set is
-- NULL. can_access_occurrence_report still needs the stored row: it lets teachers
-- on the class list read the reports of their dates.
ALTER POLICY "Canonical reports read" ON public.occurrence_reports USING (
  COALESCE(
    private.occurrence_class_session_id(class_occurrence_id) = ANY ((SELECT private.readable_class_session_ids(
      ARRAY['teaching.reports.read', 'teaching.reports.list']))::uuid[]),
    private.can_access_occurrence_class(class_occurrence_id, 'teaching.reports.read')
      OR private.can_access_occurrence_class(class_occurrence_id, 'teaching.reports.list')
  )
  OR public.can_access_occurrence_report(id)
);

-- Only the old policy used it.
DROP FUNCTION IF EXISTS private.report_class_session_id(uuid);
