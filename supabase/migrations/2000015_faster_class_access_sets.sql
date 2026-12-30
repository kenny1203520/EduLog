-- Faster sets of readable classes and classrooms, used by the read policies of
-- class_sessions and classrooms and by the functions that filter on them. Who can
-- see which row does not change. Every statement can be applied again.

-- The old join let Postgres run has_api_permission on every class in the system
-- before looking at the user's grants. The set now comes from one query, and only
-- when that cannot tell (NULL) is each class the user holds a grant in resolved.
CREATE OR REPLACE FUNCTION public.accessible_class_session_ids(p_user_id uuid, p_permission_key text) RETURNS SETOF uuid
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public'
    AS $$
DECLARE
  v_readable uuid[];
BEGIN
  IF auth.role() <> 'service_role' AND (auth.uid() IS NULL OR auth.uid() <> p_user_id) THEN
    RETURN;
  END IF;
  IF public.has_api_permission(p_user_id, p_permission_key, NULL, NULL) THEN
    RETURN QUERY SELECT session.id FROM public.class_sessions session;
    RETURN;
  END IF;
  -- The set below is the current user's. Without a role claim the check above
  -- lets another user's id through, and has_api_permission refuses it everywhere.
  IF auth.uid() IS DISTINCT FROM p_user_id THEN RETURN; END IF;

  v_readable := private.readable_class_session_ids(ARRAY[p_permission_key]);
  IF v_readable IS NOT NULL THEN
    RETURN QUERY
      SELECT session.id FROM unnest(v_readable) readable(id)
      JOIN public.class_sessions session ON session.id = readable.id;
    RETURN;
  END IF;

  RETURN QUERY
    WITH granted AS MATERIALIZED (
      SELECT target.classroom_id, target.class_session_id
      FROM private.teaching_grant_targets(p_user_id) target
    ), candidate AS MATERIALIZED (
      SELECT granted.class_session_id AS id, granted.classroom_id FROM granted
      WHERE granted.class_session_id IS NOT NULL
      UNION
      SELECT session.id, session.classroom_id FROM granted
      JOIN public.class_sessions session ON session.classroom_id = granted.classroom_id
      WHERE granted.class_session_id IS NULL
    )
    SELECT candidate.id FROM candidate
    WHERE public.has_api_permission(p_user_id, p_permission_key, candidate.classroom_id, candidate.id);
END;
$$;

-- A classroom is readable through a grant on it or on one of its classes. The old
-- body resolved the permission for each of those grants; now only for the grants
-- on classrooms, which also covers a classroom that has no classes.
CREATE OR REPLACE FUNCTION public.accessible_classroom_ids(p_user_id uuid, p_permission_key text) RETURNS SETOF uuid
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public'
    AS $$
DECLARE
  v_readable uuid[];
BEGIN
  IF auth.role() <> 'service_role' AND (auth.uid() IS NULL OR auth.uid() <> p_user_id) THEN
    RETURN;
  END IF;
  IF public.has_api_permission(p_user_id, p_permission_key, NULL, NULL) THEN
    RETURN QUERY SELECT classroom.id FROM public.classrooms classroom;
    RETURN;
  END IF;
  IF auth.uid() IS DISTINCT FROM p_user_id THEN RETURN; END IF;

  v_readable := private.readable_class_session_ids(ARRAY[p_permission_key]);
  RETURN QUERY
    WITH granted AS MATERIALIZED (
      SELECT target.classroom_id, target.class_session_id
      FROM private.teaching_grant_targets(p_user_id) target
      WHERE v_readable IS NULL OR target.class_session_id IS NULL
    )
    SELECT session.classroom_id FROM unnest(v_readable) readable(id)
    JOIN public.class_sessions session ON session.id = readable.id
    UNION
    SELECT granted.classroom_id FROM granted
    WHERE public.has_api_permission(p_user_id, p_permission_key, granted.classroom_id, granted.class_session_id);
END;
$$;
