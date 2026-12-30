-- The plain definitions of the two sets, resolving every grant one by one. When
-- a change means to alter who can read a class, change these with it.

CREATE FUNCTION pg_temp.reference_class_session_ids(p_user_id uuid, p_permission_key text) RETURNS SETOF uuid
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public'
    AS $$
BEGIN
  IF auth.role() <> 'service_role' AND (auth.uid() IS NULL OR auth.uid() <> p_user_id) THEN
    RETURN;
  END IF;
  IF public.has_api_permission(p_user_id, p_permission_key, NULL, NULL) THEN
    RETURN QUERY SELECT session.id FROM public.class_sessions session;
    RETURN;
  END IF;
  RETURN QUERY
    SELECT DISTINCT session.id
    FROM private.teaching_grant_targets(p_user_id) target
    JOIN public.class_sessions session
      ON session.id = target.class_session_id
      OR (target.class_session_id IS NULL AND session.classroom_id = target.classroom_id)
    WHERE public.has_api_permission(p_user_id, p_permission_key, session.classroom_id, session.id);
END;
$$;

CREATE FUNCTION pg_temp.reference_classroom_ids(p_user_id uuid, p_permission_key text) RETURNS SETOF uuid
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public'
    AS $$
BEGIN
  IF auth.role() <> 'service_role' AND (auth.uid() IS NULL OR auth.uid() <> p_user_id) THEN
    RETURN;
  END IF;
  IF public.has_api_permission(p_user_id, p_permission_key, NULL, NULL) THEN
    RETURN QUERY SELECT classroom.id FROM public.classrooms classroom;
    RETURN;
  END IF;
  RETURN QUERY
    SELECT DISTINCT target.classroom_id
    FROM private.teaching_grant_targets(p_user_id) target
    WHERE target.classroom_id IS NOT NULL
      AND public.has_api_permission(p_user_id, p_permission_key, target.classroom_id, target.class_session_id);
END;
$$;
