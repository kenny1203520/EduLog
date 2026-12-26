-- Rows written before normalize_global_teaching_scope existed can keep another
-- teaching id. Reports compare a course's id with its class session's, so those
-- rows offer no lessons and refuse every save. Each database generated its own
-- global id, so it is read from the trigger function rather than written here.
DO $$
DECLARE
  v_teaching uuid;
BEGIN
  SELECT substring(p.prosrc FROM '''([0-9a-f-]{36})''::uuid')::uuid INTO v_teaching
  FROM pg_catalog.pg_proc p
  WHERE p.oid = 'public.normalize_global_teaching_row()'::regprocedure;
  IF v_teaching IS NULL THEN
    RAISE EXCEPTION 'normalize_global_teaching_row() does not name a teaching id';
  END IF;
  UPDATE public.courses SET teaching_id = v_teaching WHERE teaching_id IS DISTINCT FROM v_teaching;
  UPDATE public.classrooms SET teaching_id = v_teaching WHERE teaching_id IS DISTINCT FROM v_teaching;
  UPDATE public.class_sessions SET teaching_id = v_teaching WHERE teaching_id IS DISTINCT FROM v_teaching;
END
$$;
