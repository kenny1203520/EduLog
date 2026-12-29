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
-- or NULL when working the set out would mean checking every class. A policy
-- treats NULL as "check this row the old way", so that case costs what it did
-- before instead of one check per class on every single-row read.
CREATE OR REPLACE FUNCTION private.readable_class_session_ids(p_permission_keys text[]) RETURNS uuid[]
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public'
    AS $$
DECLARE
  v_user uuid := auth.uid();
  v_keys text[];
BEGIN
  -- has_api_permission allows service_role everything, before any other rule.
  IF auth.role() = 'service_role' THEN
    RETURN ARRAY(SELECT session.id FROM public.class_sessions session);
  END IF;
  -- Every grant has_api_permission counts requires an active account.
  IF v_user IS NULL OR NOT private.account_is_active(v_user) THEN RETURN '{}'; END IF;
  -- A system.* key is never held in a class.
  v_keys := ARRAY(SELECT key FROM unnest(p_permission_keys) key WHERE key NOT LIKE 'system.%');

  -- Outside the grant targets a user holds only system-assigned roles (less any
  -- exclusion). If none of those, or a parent, allows the key at any scope, no
  -- class outside the targets is readable and no class shortcut applies.
  IF EXISTS (
    WITH RECURSIVE role_tree(role_id) AS (
      SELECT assignment.role_id FROM public.user_role_assignments assignment
      JOIN public.roles role ON role.id = assignment.role_id AND role.domain = 'teaching'
      WHERE assignment.user_id = v_user AND assignment.status = 'active' AND assignment.scope_type = 'system'
        AND assignment.effective_from <= CURRENT_DATE
        AND (assignment.effective_to IS NULL OR assignment.effective_to >= CURRENT_DATE)
      UNION
      SELECT inheritance.parent_role_id FROM public.role_inheritance inheritance
      JOIN role_tree child ON child.role_id = inheritance.role_id
    )
    SELECT 1 FROM role_tree
    JOIN public.role_permission_policies policy ON policy.role_id = role_tree.role_id AND policy.effect = 'allow'
    JOIN public.permissions permission ON permission.id = policy.permission_id
    WHERE permission.key = ANY (v_keys)
  ) THEN
    -- Every class: a system role allows the key, no exclusion can take that role
    -- away anywhere, and no class-level policy or deny exists for the key. A deny
    -- counts even at system scope, because a role held in one class only can carry it.
    IF NOT EXISTS (
         SELECT 1 FROM public.user_role_assignment_exclusions exclusion
         WHERE exclusion.user_id = v_user AND exclusion.effective_from <= CURRENT_DATE
           AND (exclusion.effective_to IS NULL OR exclusion.effective_to >= CURRENT_DATE)
       ) AND EXISTS (
         SELECT 1 FROM unnest(v_keys) wanted(key)
         WHERE public.has_api_permission(v_user, wanted.key, NULL, NULL)
           AND NOT EXISTS (
             SELECT 1 FROM public.role_permission_policies policy
             JOIN public.permissions permission ON permission.id = policy.permission_id
             WHERE permission.key = wanted.key AND (policy.scope_type <> 'system' OR policy.effect = 'deny')
           )
       ) THEN
      RETURN ARRAY(SELECT session.id FROM public.class_sessions session);
    END IF;
    -- A class outside the targets may or may not be readable: check each row.
    RETURN NULL;
  END IF;

  -- No allow can exist outside the grant targets, so checking them is complete.
  -- MATERIALIZED keeps the planner from running the check on every class first.
  RETURN ARRAY(
    WITH candidate AS MATERIALIZED (
      SELECT DISTINCT session.id, session.classroom_id
      FROM private.teaching_grant_targets(v_user) target
      JOIN public.class_sessions session
        ON session.id = target.class_session_id
        OR (target.class_session_id IS NULL AND session.classroom_id = target.classroom_id)
    )
    SELECT candidate.id FROM candidate
    -- For a signed-in user and an existing class this is what has_api_permission
    -- returns. Calling the resolver here plans it once, not once per class,
    -- which keeps single-row reads fast for a teacher of many classes.
    WHERE EXISTS (
      SELECT 1 FROM unnest(v_keys) wanted(key)
      CROSS JOIN LATERAL public.resolve_scoped_permission(
        v_user, wanted.key, candidate.classroom_id, candidate.id, CURRENT_DATE) resolved
      WHERE resolved.is_allowed AND NOT resolved.is_denied
    )
  );
END;
$$;

-- The class of a report, past the RLS of class_occurrences (reading reports does
-- not require reading occurrences). It looks the report up by id, as
-- can_access_report does, so a row the statement cannot see yet (INSERT ...
-- RETURNING) still gives no class. In private, which PostgREST does not expose.
CREATE OR REPLACE FUNCTION private.report_class_session_id(p_report_id uuid) RETURNS uuid
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public'
    AS $$
  SELECT occurrence.class_session_id FROM public.occurrence_reports report
  JOIN public.class_occurrences occurrence ON occurrence.id = report.class_occurrence_id
  WHERE report.id = p_report_id;
$$;

REVOKE ALL ON FUNCTION private.readable_class_session_ids(text[]) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION private.report_class_session_id(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.readable_class_session_ids(text[]) TO authenticated;
GRANT EXECUTE ON FUNCTION private.report_class_session_id(uuid) TO authenticated;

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
