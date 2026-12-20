-- Bridge for v2.0.0-alpha.12 databases (formerly 2000006, now part of the baseline); safe to rerun.
-- Last completed import of each source class, visible to everyone who can read the
-- EduLog classroom the import wrote to. The extension workspace shows it next to
-- every class so other devices and other teachers know whether it was synced.
-- Only the time and whether the caller ran it are returned, never who else did.
CREATE INDEX IF NOT EXISTS web_extension_import_jobs_class_sync_idx
  ON public.web_extension_import_jobs USING btree (source_class_id, updated_at DESC)
  WHERE status = 'complete';

CREATE OR REPLACE FUNCTION public.web_extension_class_sync_status(p_token_id uuid, p_token_hash text, p_operation text, p_input jsonb) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public'
    AS $$
DECLARE
  v_user uuid; v_ids text[];
BEGIN
  IF auth.role() IS DISTINCT FROM 'service_role' THEN RAISE EXCEPTION 'SERVICE_ROLE_REQUIRED'; END IF;
  SELECT user_id INTO v_user FROM public.web_extension_tokens
    WHERE id=p_token_id AND token_hash=p_token_hash AND revoked_at IS NULL AND expires_at>now() FOR SHARE;
  IF v_user IS NULL THEN RAISE EXCEPTION 'EXTENSION_AUTH_INVALID'; END IF;
  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',v_user,'role','authenticated')::text,true);
  PERFORM set_config('request.jwt.claim.sub',v_user::text,true);
  PERFORM set_config('request.jwt.claim.role','authenticated',true);
  IF p_operation='capabilities' THEN RETURN jsonb_build_object('class_sync_status',true); END IF;
  IF p_operation<>'list' OR p_input->>'source_origin' IS DISTINCT FROM 'https://corp.orangeapple.co'
    OR jsonb_typeof(p_input->'source_class_ids') IS DISTINCT FROM 'array' THEN
    RAISE EXCEPTION 'INVALID_IMPORT';
  END IF;
  IF jsonb_array_length(p_input->'source_class_ids') NOT BETWEEN 1 AND 100 THEN RAISE EXCEPTION 'INVALID_IMPORT'; END IF;
  IF EXISTS (SELECT 1 FROM jsonb_array_elements(p_input->'source_class_ids') x
             WHERE jsonb_typeof(x) IS DISTINCT FROM 'string' OR (x #>> '{}') !~ '^[0-9]{1,18}$') THEN
    RAISE EXCEPTION 'INVALID_IMPORT';
  END IF;
  SELECT array_agg(DISTINCT x) INTO v_ids FROM jsonb_array_elements_text(p_input->'source_class_ids') x;
  RETURN jsonb_build_object('items', COALESCE((
    SELECT jsonb_agg(t ORDER BY t.source_class_id) FROM (
      SELECT DISTINCT ON (j.source_class_id)
             j.source_class_id, j.updated_at AS last_synced_at, j.user_id=v_user AS synced_by_me
        FROM public.web_extension_import_jobs j
       WHERE j.source_class_id = ANY(v_ids)
         AND j.source_origin='https://corp.orangeapple.co'
         AND j.status='complete'
         AND j.classroom_id IS NOT NULL
         AND public.can_access_classroom(j.classroom_id,'teaching.classrooms.read')
       ORDER BY j.source_class_id, j.updated_at DESC
    ) t), '[]'::jsonb));
END $$;

REVOKE ALL ON FUNCTION public.web_extension_class_sync_status(p_token_id uuid, p_token_hash text, p_operation text, p_input jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.web_extension_class_sync_status(p_token_id uuid, p_token_hash text, p_operation text, p_input jsonb) TO service_role;
