-- Bridge for v2.0.0-alpha.12 databases (formerly 2000008, now part of the baseline); safe to rerun.
-- Automatic attendance only ever marked students missing from the source roster absent, so a
-- student the source marked present stayed pending whenever their report was not bound in the
-- same sync. A kept student whose source status is present now moves from pending (or the
-- system's own automatic absence) to present. A teacher's own attendance is never changed.
CREATE OR REPLACE FUNCTION public.web_extension_attendance_sync(p_token_id uuid, p_token_hash text, p_operation text, p_input jsonb) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public'
    AS $$
DECLARE
  c_reason constant text := '原站點名單無此學生（自動）';
  v_user uuid; v_job public.web_extension_import_jobs; v_session uuid;
  v_day jsonb; v_item jsonb; v_date date; v_keep uuid[]; v_skip uuid[]; v_restore uuid[]; v_present uuid[];
  v_occurrence public.class_occurrences; v_enrollment uuid; v_report public.occurrence_reports; v_count integer;
  v_items jsonb := '[]'; v_applied jsonb := '[]'; v_skipped jsonb := '[]'; v_action text; v_patch jsonb;
BEGIN
  IF auth.role() IS DISTINCT FROM 'service_role' THEN RAISE EXCEPTION 'SERVICE_ROLE_REQUIRED'; END IF;
  SELECT user_id INTO v_user FROM public.web_extension_tokens
    WHERE id=p_token_id AND token_hash=p_token_hash AND revoked_at IS NULL AND expires_at>now() FOR SHARE;
  IF v_user IS NULL THEN RAISE EXCEPTION 'EXTENSION_AUTH_INVALID'; END IF;
  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',v_user,'role','authenticated')::text,true);
  PERFORM set_config('request.jwt.claim.sub',v_user::text,true);
  PERFORM set_config('request.jwt.claim.role','authenticated',true);
  IF p_operation='capabilities' THEN RETURN jsonb_build_object('attendance_autosync',true,'makeup_reports',true); END IF;

  SELECT * INTO v_job FROM public.web_extension_import_jobs WHERE id=(p_input->>'job_id')::uuid AND user_id=v_user;
  IF v_job.id IS NULL THEN RAISE EXCEPTION 'NOT_FOUND'; END IF;
  IF NOT public.can_access_classroom(v_job.classroom_id,'teaching.classrooms.read') THEN RAISE EXCEPTION 'PERMISSION_DENIED'; END IF;

  IF p_operation='preview' THEN
    v_session:=COALESCE((p_input->>'class_session_id')::uuid,v_job.class_session_id);
    IF NOT v_session=ANY(COALESCE(v_job.report_session_ids,ARRAY[v_job.class_session_id]))
      OR NOT public.can_access_class_session(v_session,'teaching.occurrences.read') THEN RAISE EXCEPTION 'PERMISSION_DENIED'; END IF;
    IF jsonb_typeof(p_input->'days') IS DISTINCT FROM 'array' OR jsonb_array_length(p_input->'days')>200 THEN RAISE EXCEPTION 'INVALID_IMPORT'; END IF;
    FOR v_day IN SELECT value FROM jsonb_array_elements(p_input->'days') LOOP
      v_date:=(v_day->>'date')::date;
      SELECT COALESCE(array_agg((k->>'enrollment_id')::uuid),'{}') INTO v_keep FROM jsonb_array_elements(COALESCE(v_day->'keep','[]')) k;
      SELECT COALESCE(array_agg((k->>'enrollment_id')::uuid),'{}') INTO v_restore FROM jsonb_array_elements(COALESCE(v_day->'keep','[]')) k WHERE k->>'source_status' IS NULL;
      SELECT COALESCE(array_agg((k->>'enrollment_id')::uuid),'{}') INTO v_present FROM jsonb_array_elements(COALESCE(v_day->'keep','[]')) k WHERE k->>'source_status'='present';
      SELECT COALESCE(array_agg(value::uuid),'{}') INTO v_skip FROM jsonb_array_elements_text(COALESCE(v_day->'skip_enrollment_ids','[]'));
      -- An empty source day is never evidence that the whole class was absent.
      IF cardinality(v_keep)=0 THEN CONTINUE; END IF;
      FOR v_occurrence IN SELECT * FROM public.class_occurrences o WHERE o.class_session_id=v_session AND o.occurrence_date=v_date AND o.status<>'cancelled' LOOP
        FOR v_enrollment IN
          SELECT roster.enrollment_id FROM public.get_effective_occurrence_enrollment_ids(v_occurrence.id) roster
          WHERE public.history_occurrence_eligible(roster.enrollment_id,v_occurrence.id)
            AND public.can_access_enrollment(roster.enrollment_id,'teaching.enrollments.read')
            AND NOT roster.enrollment_id=ANY(v_skip)
        LOOP
          SELECT count(*) INTO v_count FROM public.occurrence_reports r WHERE r.enrollment_id=v_enrollment AND r.class_occurrence_id=v_occurrence.id;
          IF v_count>1 THEN CONTINUE; END IF;
          SELECT * INTO v_report FROM public.occurrence_reports r WHERE r.enrollment_id=v_enrollment AND r.class_occurrence_id=v_occurrence.id;
          IF v_enrollment=ANY(v_keep) THEN
            -- Present in the source: pending or the system's own absence takes it; a teacher's value stays.
            IF v_enrollment=ANY(v_present) AND (v_report.id IS NULL OR v_report.attendance_status='pending'
              OR (v_report.attendance_status='absent' AND v_report.absence_reason IS NOT DISTINCT FROM c_reason)) THEN
              v_action:='present';
            ELSIF NOT v_enrollment=ANY(v_restore) OR v_report.id IS NULL OR v_report.attendance_status<>'absent' OR v_report.absence_reason IS DISTINCT FROM c_reason THEN CONTINUE;
            ELSE v_action:='restore';
            END IF;
          ELSE
            IF v_report.id IS NOT NULL AND v_report.attendance_status<>'pending' THEN CONTINUE; END IF;
            v_action:='absent';
          END IF;
          v_items:=v_items||jsonb_build_array(jsonb_build_object('action',v_action,'date',v_date,'class_occurrence_id',v_occurrence.id,
            'enrollment_id',v_enrollment,'student_name',(SELECT s.name FROM public.enrollments e JOIN public.students s ON s.id=e.student_id WHERE e.id=v_enrollment),
            'report_id',v_report.id,'report_version',v_report.version,
            'can_write',CASE WHEN v_report.id IS NULL THEN public.can_create_occurrence_report(v_enrollment,v_occurrence.id)
              ELSE public.can_access_report(v_report.id,'teaching.reports.read') AND public.can_mutate_occurrence_report(v_report.id,'teaching.reports.update') END));
        END LOOP;
      END LOOP;
    END LOOP;
    RETURN jsonb_build_object('items',v_items,'reason',c_reason);

  ELSIF p_operation='apply' THEN
    IF jsonb_typeof(p_input->'items') IS DISTINCT FROM 'array' OR jsonb_array_length(p_input->'items')>500 THEN RAISE EXCEPTION 'INVALID_IMPORT'; END IF;
    FOR v_item IN SELECT value FROM jsonb_array_elements(p_input->'items') LOOP
      v_action:=v_item->>'action'; v_enrollment:=(v_item->>'enrollment_id')::uuid;
      SELECT * INTO v_occurrence FROM public.class_occurrences WHERE id=(v_item->>'class_occurrence_id')::uuid;
      IF v_action NOT IN ('absent','restore','present') OR v_occurrence.id IS NULL
        OR NOT v_occurrence.class_session_id=ANY(COALESCE(v_job.report_session_ids,ARRAY[v_job.class_session_id]))
        OR NOT EXISTS(SELECT 1 FROM public.get_effective_occurrence_enrollment_ids(v_occurrence.id) roster WHERE roster.enrollment_id=v_enrollment) THEN
        v_skipped:=v_skipped||jsonb_build_array(v_item||jsonb_build_object('reason','TARGET_CHANGED')); CONTINUE;
      END IF;
      SELECT * INTO v_report FROM public.occurrence_reports r WHERE r.enrollment_id=v_enrollment AND r.class_occurrence_id=v_occurrence.id FOR UPDATE;
      -- The same sync's report binding may already have written the source attendance.
      IF v_action='present' AND v_report.attendance_status='present' THEN
        v_applied:=v_applied||jsonb_build_array(jsonb_build_object('action',v_action,'class_occurrence_id',v_occurrence.id,'enrollment_id',v_enrollment,'report_id',v_report.id));
        CONTINUE;
      END IF;
      -- The teacher saw this exact report state; anything newer is theirs to keep.
      IF v_report.id IS DISTINCT FROM (v_item->>'report_id')::uuid OR v_report.version IS DISTINCT FROM (v_item->>'report_version')::integer
        OR (v_action='absent' AND v_report.id IS NOT NULL AND v_report.attendance_status<>'pending')
        OR (v_action='restore' AND (v_report.id IS NULL OR v_report.attendance_status<>'absent' OR v_report.absence_reason IS DISTINCT FROM c_reason))
        OR (v_action='present' AND v_report.id IS NOT NULL AND v_report.attendance_status<>'pending' AND NOT (v_report.attendance_status='absent' AND v_report.absence_reason IS NOT DISTINCT FROM c_reason)) THEN
        v_skipped:=v_skipped||jsonb_build_array(v_item||jsonb_build_object('reason','PREVIEW_STALE')); CONTINUE;
      END IF;
      IF v_report.id IS NULL THEN
        IF NOT public.can_create_occurrence_report(v_enrollment,v_occurrence.id) THEN RAISE EXCEPTION 'PERMISSION_DENIED'; END IF;
        INSERT INTO public.occurrence_reports(enrollment_id,class_occurrence_id,content,version) VALUES(v_enrollment,v_occurrence.id,'',1) RETURNING * INTO v_report;
      ELSIF NOT public.can_access_report(v_report.id,'teaching.reports.read') OR NOT public.can_mutate_occurrence_report(v_report.id,'teaching.reports.update') THEN
        RAISE EXCEPTION 'PERMISSION_DENIED';
      END IF;
      v_patch:=CASE WHEN v_action='absent' THEN jsonb_build_object('attendance_status','absent','absence_reason',c_reason)
        WHEN v_action='present' THEN jsonb_build_object('attendance_status','present','absence_reason',NULL)
        ELSE jsonb_build_object('attendance_status','pending','absence_reason',NULL) END;
      PERFORM public.apply_occurrence_report_lifecycle(v_report.id,v_report.version,v_patch,auth.uid(),'update');
      v_applied:=v_applied||jsonb_build_array(jsonb_build_object('action',v_action,'class_occurrence_id',v_occurrence.id,'enrollment_id',v_enrollment,'report_id',v_report.id));
    END LOOP;
    RETURN jsonb_build_object('applied',v_applied,'skipped',v_skipped);

  ELSIF p_operation='makeup' THEN
    v_enrollment:=(p_input->>'enrollment_id')::uuid;
    v_session:=COALESCE((p_input->>'class_session_id')::uuid,v_job.class_session_id);
    IF NOT v_session=ANY(COALESCE(v_job.report_session_ids,ARRAY[v_job.class_session_id])) THEN RAISE EXCEPTION 'PERMISSION_DENIED'; END IF;
    SELECT count(*) INTO v_count FROM public.class_occurrences o WHERE o.class_session_id=v_session AND o.occurrence_date=(p_input->>'date')::date AND o.status<>'cancelled';
    IF v_count<>1 THEN RETURN jsonb_build_object('report_id',NULL,'reason',CASE WHEN v_count=0 THEN 'NO_OCCURRENCE' ELSE 'AMBIGUOUS_OCCURRENCE' END); END IF;
    SELECT * INTO v_occurrence FROM public.class_occurrences o WHERE o.class_session_id=v_session AND o.occurrence_date=(p_input->>'date')::date AND o.status<>'cancelled';
    SELECT * INTO v_report FROM public.occurrence_reports r WHERE r.enrollment_id=v_enrollment AND r.class_occurrence_id=v_occurrence.id LIMIT 1;
    IF v_report.id IS NULL THEN
      SELECT * INTO v_report FROM public.create_makeup_report(v_enrollment,v_occurrence.id);
    END IF;
    RETURN jsonb_build_object('report_id',v_report.id,'class_occurrence_id',v_occurrence.id,'enrollment_id',v_enrollment);
  END IF;
  RAISE EXCEPTION 'INVALID_IMPORT';
END
$$;
