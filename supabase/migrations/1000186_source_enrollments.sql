-- Source enrollments: an Orange Apple admission that matches no EduLog class
-- is kept as an enrollment without a class (status usually `completed`), so its
-- reports are stored as unscheduled reports instead of being dropped.
BEGIN;

-- An enrollment without a class has no class scope to check. Anyone who holds
-- the same permission for the student (through any of their enrollments, or
-- globally) can use it; class-scoped enrollments keep the class scope check.
CREATE OR REPLACE FUNCTION public.can_access_enrollment(p_enrollment_id uuid, p_permission_key text DEFAULT NULL)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public AS $$
  SELECT p_permission_key IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.enrollments enrollment
    LEFT JOIN public.classrooms classroom ON classroom.id = enrollment.classroom_id
    LEFT JOIN public.class_sessions session ON session.id = enrollment.class_session_id
    WHERE enrollment.id = p_enrollment_id
      AND public.can_access_student(enrollment.student_id, p_permission_key)
      AND (
        (enrollment.class_session_id IS NULL AND enrollment.classroom_id IS NULL)
        OR public.has_teaching_permission(auth.uid(), p_permission_key,
          COALESCE(session.teaching_id, classroom.teaching_id),
          COALESCE(classroom.id, session.classroom_id), session.id)
      )
  );
$$;

-- Creates (or returns) the classless enrollment for one source admission and
-- remembers the admission mapping, so later syncs do not ask again.
CREATE OR REPLACE FUNCTION public.web_extension_source_enrollment(
  p_token_id uuid, p_token_hash text, p_operation text, p_input jsonb
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE
  v_user uuid;
  v_origin text := p_input->>'source_origin';
  v_admission text := p_input->>'source_admission_id';
  v_student uuid;
  v_course uuid;
  v_id uuid;
  v_status text := COALESCE(p_input->>'status', 'completed');
  v_link public.web_extension_source_links;
  v_enrollment public.enrollments;
  v_course_teaching uuid;
  v_created boolean := false;
BEGIN
  IF auth.role() IS DISTINCT FROM 'service_role' THEN RAISE EXCEPTION 'SERVICE_ROLE_REQUIRED'; END IF;
  SELECT user_id INTO v_user FROM public.web_extension_tokens
    WHERE id = p_token_id AND token_hash = p_token_hash AND revoked_at IS NULL AND expires_at > now() FOR SHARE;
  IF v_user IS NULL THEN RAISE EXCEPTION 'EXTENSION_AUTH_INVALID'; END IF;
  PERFORM set_config('request.jwt.claims', jsonb_build_object('sub', v_user, 'role', 'authenticated')::text, true);
  PERFORM set_config('request.jwt.claim.sub', v_user::text, true);
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);

  IF p_operation IS DISTINCT FROM 'ensure'
     OR v_origin IS DISTINCT FROM 'https://corp.orangeapple.co'
     OR v_admission IS NULL OR v_admission !~ '^[0-9]{1,40}$'
     OR v_status NOT IN ('regular', 'trial', 'completed', 'dropped')
     OR p_input->>'external_link' IS DISTINCT FROM 'https://corp.orangeapple.co/dt_admissions/' || v_admission
     OR p_input->>'start_date' IS NULL
     OR length(COALESCE(p_input->>'source_identity', '')) > 512 THEN
    RAISE EXCEPTION 'INVALID_IMPORT';
  END IF;
  v_student := (p_input->>'student_id')::uuid;
  v_course := (p_input->>'course_id')::uuid;
  v_id := (p_input->>'enrollment_id')::uuid;
  IF v_student IS NULL OR v_course IS NULL OR v_id IS NULL THEN RAISE EXCEPTION 'INVALID_IMPORT'; END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended(v_user::text || v_origin || 'source-enrollment' || v_admission, 0));

  SELECT * INTO v_link FROM public.web_extension_source_links
    WHERE user_id = v_user AND source_origin = v_origin AND source_kind = 'enrollment' AND source_id = v_admission FOR UPDATE;
  IF v_link.id IS NOT NULL THEN
    SELECT * INTO v_enrollment FROM public.enrollments WHERE id = v_link.edulog_id;
    IF v_enrollment.id IS NULL OR NOT public.can_access_enrollment(v_enrollment.id, 'teaching.enrollments.read') THEN
      RAISE EXCEPTION 'PERMISSION_DENIED';
    END IF;
    IF v_enrollment.student_id <> v_student OR v_enrollment.course_id <> v_course THEN
      RAISE EXCEPTION 'SOURCE_MAPPING_CONFLICT';
    END IF;
  ELSE
    SELECT * INTO v_enrollment FROM public.enrollments WHERE id = v_id;
    IF v_enrollment.id IS NOT NULL THEN
      -- A retry after a lost response: accept only the same classless enrollment.
      IF v_enrollment.class_session_id IS NOT NULL OR v_enrollment.student_id <> v_student OR v_enrollment.course_id <> v_course
         OR NOT public.can_access_enrollment(v_enrollment.id, 'teaching.enrollments.read') THEN
        RAISE EXCEPTION 'SOURCE_MAPPING_CONFLICT';
      END IF;
    ELSE
      SELECT teaching_id INTO v_course_teaching FROM public.courses WHERE id = v_course;
      IF v_course_teaching IS NULL THEN RAISE EXCEPTION 'INVALID_REFERENCE'; END IF;
      IF NOT public.can_access_student(v_student, 'teaching.students.read')
         OR NOT public.can_access_student(v_student, 'teaching.enrollments.create') THEN
        RAISE EXCEPTION 'PERMISSION_DENIED';
      END IF;
      -- Keep the course inside an institution where this student already studies with the caller.
      IF NOT EXISTS (
        SELECT 1 FROM public.enrollments other
        LEFT JOIN public.class_sessions session ON session.id = other.class_session_id
        LEFT JOIN public.classrooms classroom ON classroom.id = other.classroom_id
        JOIN public.courses course ON course.id = other.course_id
        WHERE other.student_id = v_student
          AND COALESCE(session.teaching_id, classroom.teaching_id, course.teaching_id) = v_course_teaching
          AND public.can_access_enrollment(other.id, 'teaching.enrollments.read')
      ) THEN
        RAISE EXCEPTION 'INVALID_REFERENCE';
      END IF;
      INSERT INTO public.enrollments(id, student_id, course_id, class_session_id, classroom_id, status, start_date, time_zone, external_link, user_id)
        VALUES (v_id, v_student, v_course, NULL, NULL, v_status, (p_input->>'start_date')::date, 'Asia/Taipei', p_input->>'external_link', v_user)
        RETURNING * INTO v_enrollment;
      v_created := true;
    END IF;
    INSERT INTO public.web_extension_source_links(user_id, source_origin, source_kind, source_id, edulog_id)
      VALUES (v_user, v_origin, 'enrollment', v_admission, v_enrollment.id)
      ON CONFLICT (user_id, source_origin, source_kind, source_id) DO UPDATE SET edulog_id = EXCLUDED.edulog_id, updated_at = now();
  END IF;

  INSERT INTO public.web_extension_mapping_memory(user_id, source_origin, kind, source_key, scope_key, source_class_id, source_identity, target_id, student_id, course_id, class_session_id)
    VALUES (v_user, v_origin, 'admission', v_admission, '', p_input->>'source_class_id', p_input->>'source_identity', v_enrollment.id, v_enrollment.student_id, v_enrollment.course_id, v_enrollment.class_session_id)
    ON CONFLICT (user_id, source_origin, kind, source_key, scope_key) DO UPDATE SET
      target_id = EXCLUDED.target_id, student_id = EXCLUDED.student_id, course_id = EXCLUDED.course_id,
      class_session_id = EXCLUDED.class_session_id, source_identity = COALESCE(EXCLUDED.source_identity, web_extension_mapping_memory.source_identity),
      revision = gen_random_uuid(), updated_at = now();

  RETURN jsonb_build_object('created', v_created, 'enrollment', jsonb_build_object(
    'id', v_enrollment.id, 'student_id', v_enrollment.student_id, 'course_id', v_enrollment.course_id,
    'class_session_id', v_enrollment.class_session_id, 'classroom_id', v_enrollment.classroom_id,
    'status', v_enrollment.status, 'start_date', v_enrollment.start_date, 'external_link', v_enrollment.external_link));
END $$;

REVOKE ALL ON FUNCTION public.web_extension_source_enrollment(uuid, text, text, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.web_extension_source_enrollment(uuid, text, text, jsonb) TO service_role;

-- Unscheduled reports of a classless source enrollment must still list.
-- The list joined class_sessions with an inner join and checked the class;
-- can_access_enrollment above already decides class-bound access.
DO $migration$
DECLARE
  v_definition text;
  v_join constant text := 'JOIN public.class_sessions cs ON cs.id=e.class_session_id';
  v_check constant text := 'AND public.can_access_class_session(cs.id,''teaching.class_sessions.read'')';
BEGIN
  v_definition := pg_get_functiondef('public.enrollment_history_access(text,jsonb)'::regprocedure);
  IF array_length(string_to_array(v_definition, v_join), 1) <> 2
     OR array_length(string_to_array(v_definition, v_check), 1) <> 2 THEN
    RAISE EXCEPTION 'ENROLLMENT_HISTORY_LIST_PATCH_FAILED';
  END IF;
  v_definition := replace(v_definition, v_join, 'LEFT ' || v_join);
  v_definition := replace(v_definition, v_check,
    'AND (e.class_session_id IS NULL OR public.can_access_class_session(cs.id,''teaching.class_sessions.read''))');
  EXECUTE v_definition;
END
$migration$;

NOTIFY pgrst, 'reload schema';
COMMIT;
