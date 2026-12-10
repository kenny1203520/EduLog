-- Koding homework check comparison candidates.
--
-- The homework check picks another student's Orange Apple account to compare
-- code against. koding_comparison_candidates() lists every student the caller
-- may read credentials for, with the enrollments the caller may see and only
-- the Orange Apple usernames. Passwords and other platforms are never returned.

BEGIN;

CREATE OR REPLACE FUNCTION public.koding_comparison_candidates()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_items jsonb;
BEGIN
  IF v_user_id IS NULL OR auth.role() <> 'authenticated' THEN
    RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'AUTH_REQUIRED';
  END IF;

  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'id', student.id,
    'name', student.name,
    'enrollments', COALESCE(enrollments.items, '[]'::jsonb),
    'koding_accounts', COALESCE(accounts.items, '[]'::jsonb)
  ) ORDER BY student.name, student.id), '[]'::jsonb)
  INTO v_items
  FROM public.students student
  LEFT JOIN LATERAL (
    SELECT jsonb_agg(jsonb_build_object(
      'id', enrollment.id,
      'status', enrollment.status,
      'course_id', enrollment.course_id,
      'course_name', COALESCE(NULLIF(btrim(course.display_name), ''), concat_ws(' ', course.subject, course.stage)),
      'class_session_id', enrollment.class_session_id,
      'class_session_name', session.name,
      'classroom_name', classroom.name,
      'koding_admission_id', enrollment.koding_admission_id
    ) ORDER BY session.name NULLS LAST, enrollment.id) AS items
    FROM public.enrollments enrollment
    LEFT JOIN public.courses course ON course.id = enrollment.course_id
    LEFT JOIN public.class_sessions session ON session.id = enrollment.class_session_id
    LEFT JOIN public.classrooms classroom ON classroom.id = enrollment.classroom_id
    WHERE enrollment.student_id = student.id
      AND enrollment.status IS DISTINCT FROM 'dropped'
      -- Same rule as get_student_profile_page: only classes the caller may read.
      AND public.has_api_permission(v_user_id, 'teaching.students.read', enrollment.classroom_id, enrollment.class_session_id)
  ) enrollments ON TRUE
  LEFT JOIN LATERAL (
    SELECT jsonb_agg(jsonb_build_object(
      'id', credential.id,
      'username', btrim(credential.username)
    ) ORDER BY credential.created_at, credential.id) AS items
    FROM public.student_credentials credential
    -- Keep in step with KODING_PLATFORM_ALIASES in app/src/utils/koding.ts.
    WHERE credential.student_id = student.id
      AND lower(btrim(credential.platform)) IN ('koding school (orange apple)', 'koding school', 'orange apple')
      AND NULLIF(btrim(credential.username), '') IS NOT NULL
  ) accounts ON TRUE
  WHERE public.can_access_sensitive_student(student.id, 'teaching.student_credentials.read');

  RETURN v_items;
END;
$$;

REVOKE ALL ON FUNCTION public.koding_comparison_candidates() FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.koding_comparison_candidates() TO authenticated;
COMMENT ON FUNCTION public.koding_comparison_candidates()
  IS 'Lists students whose credentials the caller may read, with visible enrollments and Orange Apple usernames only (no passwords), for the Koding homework check comparison group.';

COMMIT;

NOTIFY pgrst, 'reload schema';
