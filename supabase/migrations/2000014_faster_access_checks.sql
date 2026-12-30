-- Faster read checks for students, class occurrences and occurrence reports.
-- Who can see which row does not change. Every statement can be applied again.

-- The old body correlated the enrollments EXISTS on student.id, which Postgres
-- plans as a hashed SubPlan: it resolved the permission for every enrollment in
-- the system. Correlating on the argument reads only this student's rows. The
-- students row must still exist, and a NULL id or key still gives false.
CREATE OR REPLACE FUNCTION public.can_access_student(p_student_id uuid, p_permission_key text DEFAULT NULL::text) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public'
    AS $$
  SELECT p_permission_key IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.students student
    WHERE student.id = p_student_id AND (
      public.has_teaching_permission(auth.uid(), p_permission_key,
        NULL, NULL, NULL)
      OR EXISTS (
        SELECT 1 FROM public.enrollments enrollment
        LEFT JOIN public.classrooms classroom ON classroom.id = enrollment.classroom_id
        LEFT JOIN public.class_sessions session ON session.id = enrollment.class_session_id
        WHERE enrollment.student_id = p_student_id
          AND public.has_teaching_permission(auth.uid(), p_permission_key,
            COALESCE(session.teaching_id, classroom.teaching_id),
            COALESCE(classroom.id, session.classroom_id), session.id)
      )
    )
  );
$$;

-- The class sessions where the current user holds any of the keys: exactly
--   { s : has_api_permission(auth.uid(), key, s.classroom_id, s.id) },
-- or NULL when only the resolver can tell. A policy treats NULL as "check this
-- row the old way", so those accounts read exactly as they did before.
--
-- The resolver is never called once per class here: a single-row read pays for
-- the whole set, so its cost must not grow with the classes a teacher has.
CREATE OR REPLACE FUNCTION private.readable_class_session_ids(p_permission_keys text[]) RETURNS uuid[]
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public', 'pg_temp'
    AS $$
DECLARE
  v_user uuid := auth.uid();
  v_keys text[];
  v_roles uuid[];
BEGIN
  -- The old checks treat a service_role claim each in their own way.
  IF auth.role() = 'service_role' THEN RETURN NULL; END IF;
  -- Every grant has_api_permission counts requires an active account.
  IF v_user IS NULL OR NOT private.account_is_active(v_user) THEN RETURN '{}'; END IF;
  -- A system.* key is never held in a class.
  v_keys := ARRAY(SELECT key FROM unnest(p_permission_keys) key WHERE key NOT LIKE 'system.%');

  -- An exclusion can take a role away in one class, and a class-level policy or a
  -- deny can change what a role means there. Without them a role allows a key
  -- wherever it is held, which is what the rest of this function relies on.
  IF EXISTS (
    SELECT 1 FROM public.user_role_assignment_exclusions exclusion
    WHERE exclusion.user_id = v_user AND exclusion.effective_from <= CURRENT_DATE
      AND (exclusion.effective_to IS NULL OR exclusion.effective_to >= CURRENT_DATE)
  ) OR EXISTS (
    SELECT 1 FROM public.role_permission_policies policy
    JOIN public.permissions permission ON permission.id = policy.permission_id
    WHERE permission.key = ANY (v_keys) AND (policy.scope_type <> 'system' OR policy.effect = 'deny')
  ) THEN
    RETURN NULL;
  END IF;

  -- The roles that allow a key, themselves or through a role they inherit from.
  v_roles := ARRAY(
    WITH RECURSIVE allowing(role_id) AS (
      SELECT policy.role_id FROM public.role_permission_policies policy
      JOIN public.permissions permission ON permission.id = policy.permission_id
      WHERE permission.key = ANY (v_keys)
      UNION
      SELECT inheritance.role_id FROM public.role_inheritance inheritance
      JOIN allowing parent ON parent.role_id = inheritance.parent_role_id
    )
    SELECT allowing.role_id FROM allowing
    JOIN public.roles role ON role.id = allowing.role_id AND role.domain = 'teaching'
  );

  IF EXISTS (
    SELECT 1 FROM public.user_role_assignments assignment
    WHERE assignment.user_id = v_user AND assignment.status = 'active' AND assignment.scope_type = 'system'
      AND assignment.role_id = ANY (v_roles) AND assignment.effective_from <= CURRENT_DATE
      AND (assignment.effective_to IS NULL OR assignment.effective_to >= CURRENT_DATE)
  ) THEN
    RETURN ARRAY(SELECT session.id FROM public.class_sessions session);
  END IF;

  RETURN ARRAY(
    SELECT session.id FROM public.user_role_assignments assignment
    JOIN public.class_sessions session ON session.classroom_id = assignment.scope_id
    WHERE assignment.user_id = v_user AND assignment.status = 'active' AND assignment.scope_type = 'classroom'
      AND assignment.role_id = ANY (v_roles) AND assignment.effective_from <= CURRENT_DATE
      AND (assignment.effective_to IS NULL OR assignment.effective_to >= CURRENT_DATE)
    UNION
    SELECT assignment.scope_id FROM public.user_role_assignments assignment
    WHERE assignment.user_id = v_user AND assignment.status = 'active' AND assignment.scope_type = 'class_session'
      AND assignment.role_id = ANY (v_roles) AND assignment.effective_from <= CURRENT_DATE
      AND (assignment.effective_to IS NULL OR assignment.effective_to >= CURRENT_DATE)
    UNION
    SELECT grant_row.class_session_id FROM public.class_session_teacher_role_grants grant_row
    WHERE grant_row.user_id = v_user AND grant_row.role_id = ANY (v_roles)
      AND grant_row.effective_from <= CURRENT_DATE
      AND (grant_row.effective_to IS NULL OR grant_row.effective_to >= CURRENT_DATE)
  );
END;
$$;

-- The class of a report, past the RLS of class_occurrences (reading reports does
-- not require reading occurrences). It looks the report up by id, as
-- can_access_report does, so a row the statement cannot see yet (INSERT ...
-- RETURNING) still gives no class. In private, which PostgREST does not expose.
CREATE OR REPLACE FUNCTION private.report_class_session_id(p_report_id uuid) RETURNS uuid
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public', 'pg_temp'
    AS $$
  SELECT occurrence.class_session_id FROM public.occurrence_reports report
  JOIN public.class_occurrences occurrence ON occurrence.id = report.class_occurrence_id
  WHERE report.id = p_report_id;
$$;

REVOKE ALL ON FUNCTION private.readable_class_session_ids(text[]) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION private.report_class_session_id(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.readable_class_session_ids(text[]) TO authenticated;
GRANT EXECUTE ON FUNCTION private.report_class_session_id(uuid) TO authenticated;

-- Take both table locks together, or neither, and give up waiting after two
-- seconds: a queued ALTER POLICY would otherwise stall every later reader, or
-- deadlock with a transaction that read the tables in the other order.
DO $$
BEGIN
  FOR attempt IN 1..30 LOOP
    BEGIN
      SET LOCAL lock_timeout = '2s';
      LOCK TABLE public.class_occurrences, public.occurrence_reports IN ACCESS EXCLUSIVE MODE;
      RETURN;
    EXCEPTION WHEN lock_not_available OR deadlock_detected THEN
      PERFORM pg_sleep(0.5);
    END;
  END LOOP;
  RAISE EXCEPTION 'class_occurrences or occurrence_reports stayed in use; stop the API and run the migration again';
END;
$$;

-- "x = ANY (NULL)" is NULL, so COALESCE runs the old check only when the set is NULL.
ALTER POLICY "Teaching occurrences read" ON public.class_occurrences USING (
  COALESCE(
    class_session_id = ANY ((SELECT private.readable_class_session_ids(
      ARRAY['teaching.occurrences.read', 'teaching.occurrences.list']))::uuid[]),
    public.can_access_class_session(class_session_id, 'teaching.occurrences.read')
      OR public.can_access_class_session(class_session_id, 'teaching.occurrences.list')
  )
);

ALTER POLICY "Canonical reports read" ON public.occurrence_reports USING (
  COALESCE(
    private.report_class_session_id(id) = ANY ((SELECT private.readable_class_session_ids(
      ARRAY['teaching.reports.read', 'teaching.reports.list']))::uuid[]),
    public.can_access_report(id, 'teaching.reports.read')
      OR public.can_access_report(id, 'teaching.reports.list')
  )
  OR public.can_access_occurrence_report(id)
);
