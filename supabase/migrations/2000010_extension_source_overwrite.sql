-- Extension sync treats the source site as the truth:
--   * attendance present, absent and not-yet-taken replace the EduLog value, a teacher's included;
--     the inferred absence for a student missing from the source roster still only takes a pending report
--   * the source lesson becomes the report's primary lesson entry. A lesson already recorded as a
--     secondary entry swaps places with the primary; nothing is removed.

CREATE OR REPLACE FUNCTION public.web_extension_attendance_sync(p_token_id uuid, p_token_hash text, p_operation text, p_input jsonb) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public'
    AS $$
DECLARE
  c_reason constant text := '原站點名單無此學生（自動）';
  v_user uuid; v_job public.web_extension_import_jobs; v_session uuid;
  v_day jsonb; v_item jsonb; v_date date; v_keep uuid[]; v_skip uuid[]; v_restore uuid[]; v_present uuid[]; v_absent uuid[]; v_pending uuid[];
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
      SELECT COALESCE(array_agg((k->>'enrollment_id')::uuid),'{}') INTO v_absent FROM jsonb_array_elements(COALESCE(v_day->'keep','[]')) k WHERE k->>'source_status'='absent';
      SELECT COALESCE(array_agg((k->>'enrollment_id')::uuid),'{}') INTO v_pending FROM jsonb_array_elements(COALESCE(v_day->'keep','[]')) k WHERE k->>'source_status'='pending';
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
            -- The source status replaces the EduLog one, a teacher's value included.
            IF v_enrollment=ANY(v_present) AND (v_report.id IS NULL OR v_report.attendance_status<>'present') THEN
              v_action:='present';
            ELSIF v_enrollment=ANY(v_absent) AND (v_report.id IS NULL OR v_report.attendance_status<>'absent' OR v_report.absence_reason IS NOT DISTINCT FROM c_reason) THEN
              v_action:='source_absent';
            ELSIF v_enrollment=ANY(v_pending) AND v_report.id IS NOT NULL AND v_report.attendance_status<>'pending' THEN
              v_action:='pending';
            ELSIF v_enrollment=ANY(v_restore) AND v_report.id IS NOT NULL AND v_report.attendance_status='absent' AND v_report.absence_reason IS NOT DISTINCT FROM c_reason THEN
              v_action:='restore';
            ELSE CONTINUE;
            END IF;
          ELSE
            IF v_report.id IS NOT NULL AND v_report.attendance_status<>'pending' THEN CONTINUE; END IF;
            v_action:='absent';
          END IF;
          v_items:=v_items||jsonb_build_array(jsonb_build_object('action',v_action,'date',v_date,'class_occurrence_id',v_occurrence.id,
            'enrollment_id',v_enrollment,'student_name',(SELECT s.name FROM public.enrollments e JOIN public.students s ON s.id=e.student_id WHERE e.id=v_enrollment),
            'report_id',v_report.id,'report_version',v_report.version,'attendance_status',v_report.attendance_status,'absence_reason',v_report.absence_reason,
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
      IF v_action NOT IN ('absent','restore','present','source_absent','pending') OR v_occurrence.id IS NULL
        OR NOT v_occurrence.class_session_id=ANY(COALESCE(v_job.report_session_ids,ARRAY[v_job.class_session_id]))
        OR NOT EXISTS(SELECT 1 FROM public.get_effective_occurrence_enrollment_ids(v_occurrence.id) roster WHERE roster.enrollment_id=v_enrollment) THEN
        v_skipped:=v_skipped||jsonb_build_array(v_item||jsonb_build_object('reason','TARGET_CHANGED')); CONTINUE;
      END IF;
      SELECT * INTO v_report FROM public.occurrence_reports r WHERE r.enrollment_id=v_enrollment AND r.class_occurrence_id=v_occurrence.id FOR UPDATE;
      -- The same sync's report binding may already have written the source attendance.
      IF (v_action='present' AND v_report.attendance_status='present')
        OR (v_action='source_absent' AND v_report.attendance_status='absent' AND v_report.absence_reason IS DISTINCT FROM c_reason)
        OR (v_action='pending' AND v_report.attendance_status='pending') THEN
        v_applied:=v_applied||jsonb_build_array(jsonb_build_object('action',v_action,'class_occurrence_id',v_occurrence.id,'enrollment_id',v_enrollment,'report_id',v_report.id));
        CONTINUE;
      END IF;
      -- The teacher confirmed this exact report state; a newer one needs a new preview.
      IF v_report.id IS DISTINCT FROM (v_item->>'report_id')::uuid OR v_report.version IS DISTINCT FROM (v_item->>'report_version')::integer
        OR (v_action='absent' AND v_report.id IS NOT NULL AND v_report.attendance_status<>'pending')
        OR (v_action='restore' AND (v_report.id IS NULL OR v_report.attendance_status<>'absent' OR v_report.absence_reason IS DISTINCT FROM c_reason)) THEN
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
        WHEN v_action='source_absent' THEN jsonb_build_object('attendance_status','absent','absence_reason',NULL)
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

CREATE OR REPLACE FUNCTION public.enrollment_history_access(p_operation text, p_input jsonb) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public'
    AS $_$
#variable_conflict use_column
DECLARE
 v_entries jsonb; v_entry_id uuid; h public.enrollment_history_reports; o public.class_occurrences; r public.occurrence_reports; v_enrollment public.enrollments;
 b public.enrollment_history_bindings; v_items jsonb:='[]'; v_rows jsonb:='[]'; v_patch jsonb; v_conflicts jsonb;
 v_row jsonb; v_context jsonb; v_id uuid; v_limit integer:=LEAST(50,GREATEST(1,COALESCE((p_input->>'limit')::integer,50)));
 v_cursor date; v_cursor_id uuid; v_scope text; v_fingerprint text; v_report uuid; v_version integer;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'PERMISSION_DENIED'; END IF;
 IF p_operation IN ('route','route-linked') THEN
   IF p_operation='route' AND (jsonb_typeof(p_input->'dates') IS DISTINCT FROM 'array' OR jsonb_array_length(p_input->'dates') NOT BETWEEN 1 AND 50) THEN RAISE EXCEPTION 'INVALID_IMPORT'; END IF;
   IF p_operation='route-linked' AND (jsonb_typeof(p_input->'linked_report_ids') IS DISTINCT FROM 'array' OR jsonb_array_length(p_input->'linked_report_ids') NOT BETWEEN 1 AND 50 OR EXISTS(SELECT 1 FROM jsonb_array_elements_text(p_input->'linked_report_ids') id WHERE id !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$') OR (p_input ? 'linked_history_ids' AND (jsonb_typeof(p_input->'linked_history_ids') IS DISTINCT FROM 'array' OR jsonb_array_length(p_input->'linked_history_ids') NOT BETWEEN 1 AND 50 OR EXISTS(SELECT 1 FROM jsonb_array_elements_text(p_input->'linked_history_ids') id WHERE id !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$')))) THEN RAISE EXCEPTION 'INVALID_IMPORT'; END IF;
   IF NOT public.can_access_enrollment((p_input->>'enrollment_id')::uuid,'teaching.enrollments.read') OR NOT public.can_access_enrollment((p_input->>'enrollment_id')::uuid,'teaching.reports.read') THEN RAISE EXCEPTION 'PERMISSION_DENIED'; END IF;
   SELECT COALESCE(jsonb_agg(x.row ORDER BY x.id),'[]') INTO v_items FROM (
    SELECT o.id,jsonb_build_object(
      'id',o.id,'class_occurrence_id',o.id,'class_session_id',o.class_session_id,'occurrence_date',o.occurrence_date,'class_name',s.name,'start_time',o.original_start_time,'end_time',o.original_end_time,
      'enrollment',public.web_extension_target('enrollment',(p_input->>'enrollment_id')::uuid),
      'report',CASE WHEN r.id IS NOT NULL AND public.can_access_report(r.id,'teaching.reports.read') THEN (to_jsonb(r)-'user_id')||jsonb_build_object('lesson_entry_labels',COALESCE((
        SELECT jsonb_agg(jsonb_build_object('id',entry.value->>'id','enrollment_id',entry.value->>'enrollment_id','enrollment_name',student.name,'course_id',course.id,'course_name',COALESCE(course.display_name,course.subject),'lesson_id',lesson.id,'lesson_name',lesson.title) ORDER BY entry.value->>'id')
        FROM jsonb_array_elements(COALESCE(r.lesson_entries,'[]'::jsonb)) entry(value)
        JOIN public.enrollments entry_enrollment ON entry_enrollment.id=(entry.value->>'enrollment_id')::uuid
        JOIN public.students student ON student.id=entry_enrollment.student_id
        JOIN public.courses course ON course.id=entry_enrollment.course_id
        LEFT JOIN public.lessons lesson ON lesson.id=(entry.value->>'lesson_id')::uuid
        WHERE public.can_access_enrollment(entry_enrollment.id,'teaching.enrollments.read') AND public.can_access_student(student.id,'teaching.students.read')
      ),'[]'::jsonb)) END,
      'ambiguous_report',COALESCE(r.match_count>1,false),
      'can_write',CASE WHEN r.match_count>1 THEN false WHEN r.id IS NULL THEN public.can_create_occurrence_report((p_input->>'enrollment_id')::uuid,o.id) ELSE public.can_access_report(r.id,'teaching.reports.read') AND public.can_mutate_occurrence_report(r.id,'teaching.reports.update') END
    ) row
    FROM public.class_occurrences o JOIN public.class_sessions s ON s.id=o.class_session_id
    LEFT JOIN LATERAL (
      SELECT candidate.*,count(*) OVER() AS match_count
      FROM public.occurrence_reports candidate
      WHERE candidate.class_occurrence_id=o.id AND (
        candidate.enrollment_id=(p_input->>'enrollment_id')::uuid
        OR EXISTS(SELECT 1 FROM jsonb_array_elements(COALESCE(candidate.lesson_entries,'[]'::jsonb)) entry(value) WHERE entry.value->>'enrollment_id'=p_input->>'enrollment_id')
        OR (p_operation='route' AND EXISTS(
          SELECT 1 FROM public.enrollments target_enrollment
          JOIN public.courses target_course ON target_course.id=target_enrollment.course_id
          JOIN public.enrollments anchor_enrollment ON anchor_enrollment.id=candidate.enrollment_id
          JOIN public.courses anchor_course ON anchor_course.id=anchor_enrollment.course_id
          WHERE target_enrollment.id=(p_input->>'enrollment_id')::uuid
            AND anchor_enrollment.student_id=target_enrollment.student_id
            AND anchor_course.teaching_id=target_course.teaching_id
            AND public.history_occurrence_eligible(anchor_enrollment.id,o.id)
        ))
        OR (p_operation='route-linked' AND candidate.id::text IN (SELECT jsonb_array_elements_text(p_input->'linked_report_ids')) AND EXISTS(
          SELECT 1
          FROM public.enrollment_history_reports history
          JOIN public.enrollments linked_enrollment ON linked_enrollment.id=history.enrollment_id
          JOIN public.courses linked_course ON linked_course.id=linked_enrollment.course_id
          JOIN public.enrollments target_enrollment ON target_enrollment.id=(p_input->>'enrollment_id')::uuid
          JOIN public.courses target_course ON target_course.id=target_enrollment.course_id
          JOIN public.enrollments anchor_enrollment ON anchor_enrollment.id=candidate.enrollment_id
          JOIN public.courses anchor_course ON anchor_course.id=anchor_enrollment.course_id
          WHERE history.linked_report_id=candidate.id
            AND (history.enrollment_id=target_enrollment.id OR (
              history.id::text IN (SELECT jsonb_array_elements_text(p_input->'linked_history_ids'))
              AND public.can_access_enrollment(history.enrollment_id,'teaching.enrollments.read')
              AND public.can_access_enrollment(history.enrollment_id,'teaching.reports.read')
              AND linked_enrollment.student_id=target_enrollment.student_id
              AND linked_course.teaching_id=target_course.teaching_id
              AND anchor_enrollment.student_id=target_enrollment.student_id
              AND anchor_course.teaching_id=target_course.teaching_id
            ))
        ))
      )
      AND (p_operation='route' OR candidate.id::text IN (SELECT jsonb_array_elements_text(p_input->'linked_report_ids')))
      ORDER BY (candidate.enrollment_id=(p_input->>'enrollment_id')::uuid) DESC,candidate.id
      LIMIT 1
    ) r ON true
    WHERE o.status<>'cancelled'
      AND public.can_access_class_session(s.id,'teaching.occurrences.read') AND public.can_access_class_session(s.id,'teaching.class_sessions.read')
      AND ((p_operation='route' AND o.occurrence_date IN (SELECT value::date FROM jsonb_array_elements_text(p_input->'dates')))
        OR (p_operation='route-linked' AND r.id IS NOT NULL AND EXISTS(
          SELECT 1 FROM public.enrollment_history_reports history
          WHERE history.linked_report_id=r.id
            AND (history.enrollment_id=(p_input->>'enrollment_id')::uuid
              OR history.id::text IN (SELECT jsonb_array_elements_text(p_input->'linked_history_ids')))
            AND r.id::text IN (SELECT jsonb_array_elements_text(p_input->'linked_report_ids'))
        )))
      AND (p_operation='route-linked' OR public.history_occurrence_eligible((p_input->>'enrollment_id')::uuid,o.id)
        OR (r.id IS NOT NULL AND public.history_occurrence_eligible(r.enrollment_id,o.id)))
      AND (p_input->>'cursor' IS NULL OR o.id>(p_input->>'cursor')::uuid)
    ORDER BY o.id LIMIT v_limit+1
   ) x;
   RETURN jsonb_build_object('items',CASE WHEN jsonb_array_length(v_items)>v_limit THEN v_items-v_limit ELSE v_items END,'next_cursor',CASE WHEN jsonb_array_length(v_items)>v_limit THEN v_items->(v_limit-1)->>'id' END);
  END IF;
 IF p_operation IN ('list','detail') THEN
   IF p_operation='detail' THEN
     SELECT * INTO h FROM public.enrollment_history_reports WHERE id=(p_input->>'id')::uuid;
     IF h.id IS NULL THEN RAISE EXCEPTION 'NOT_FOUND'; END IF;
     IF NOT public.can_access_enrollment(h.enrollment_id,'teaching.enrollments.read') OR NOT public.can_access_enrollment(h.enrollment_id,'teaching.reports.read') THEN RAISE EXCEPTION 'PERMISSION_DENIED'; END IF;
     RETURN to_jsonb(h)-'user_id';
   END IF;
   IF p_input->>'enrollment_id' IS NULL AND p_input->>'student_id' IS NULL THEN RAISE EXCEPTION 'INVALID_IMPORT'; END IF;
   IF p_input->>'sort'='nearest' THEN
     IF p_input->>'anchor_date' IS NULL THEN RAISE EXCEPTION 'INVALID_IMPORT'; END IF;
     v_scope:=md5(jsonb_build_array(p_input->>'enrollment_id',p_input->>'student_id',p_input->>'course_id',p_input->>'source_admission_id',p_input->>'unlinked_only',p_input->>'date_from',p_input->>'date_to',p_input->>'anchor_date')::text);
   END IF;
   IF p_input->>'cursor' IS NOT NULL THEN
     IF p_input->>'sort'='nearest' THEN
       IF split_part(p_input->>'cursor','|',1)<>'h1' OR split_part(p_input->>'cursor','|',2)<>v_scope THEN RAISE EXCEPTION 'INVALID_CURSOR'; END IF;
       v_cursor:=split_part(p_input->>'cursor','|',3)::date;v_cursor_id:=split_part(p_input->>'cursor','|',4)::uuid;
     ELSE v_cursor:=split_part(p_input->>'cursor','|',1)::date; v_cursor_id:=split_part(p_input->>'cursor','|',2)::uuid; END IF;
   END IF;
   SELECT COALESCE(jsonb_agg(x.row ORDER BY x.distance,x.nearest_date,x.nearest_id,x.report_date DESC,x.id DESC),'[]') INTO v_items FROM (
     SELECT h.id,h.report_date,CASE WHEN p_input->>'sort'='nearest' THEN abs(h.report_date-(p_input->>'anchor_date')::date) ELSE 0 END distance,CASE WHEN p_input->>'sort'='nearest' THEN h.report_date END nearest_date,CASE WHEN p_input->>'sort'='nearest' THEN h.id END nearest_id,(to_jsonb(h)-'user_id')||jsonb_build_object('kind','history_report','template_only',true,'date_difference',h.report_date-(p_input->>'anchor_date')::date,'student_id',e.student_id,'student_name',s.name,'course_id',e.course_id,'course_name',COALESCE(c.display_name,c.subject),'lesson_name',l.title,'class_name',cs.name) row
     FROM public.enrollment_history_reports h JOIN public.enrollments e ON e.id=h.enrollment_id JOIN public.students s ON s.id=e.student_id JOIN public.courses c ON c.id=e.course_id LEFT JOIN public.class_sessions cs ON cs.id=e.class_session_id
     LEFT JOIN public.lessons l ON l.id=h.lesson_id
     WHERE h.retired_as IS NULL AND (p_input->>'enrollment_id' IS NULL OR h.enrollment_id=(p_input->>'enrollment_id')::uuid)
       AND (p_input->>'student_id' IS NULL OR e.student_id=(p_input->>'student_id')::uuid)
       AND (p_input->>'course_id' IS NULL OR e.course_id=(p_input->>'course_id')::uuid)
       AND (NOT COALESCE((p_input->>'unlinked_only')::boolean,false) OR h.linked_report_id IS NULL)
       AND (p_input->>'source_admission_id' IS NULL OR h.source_admission_id=p_input->>'source_admission_id')
       AND (p_input->>'date_from' IS NULL OR h.report_date>=(p_input->>'date_from')::date)
       AND (p_input->>'date_to' IS NULL OR h.report_date<=(p_input->>'date_to')::date)
       AND (v_cursor IS NULL OR CASE WHEN p_input->>'sort'='nearest' THEN (abs(h.report_date-(p_input->>'anchor_date')::date),h.report_date,h.id)>(abs(v_cursor-(p_input->>'anchor_date')::date),v_cursor,v_cursor_id) ELSE (h.report_date,h.id)<(v_cursor,v_cursor_id) END)
       AND public.can_access_enrollment(e.id,'teaching.enrollments.read') AND public.can_access_enrollment(e.id,'teaching.reports.read')
       AND public.can_access_student(e.student_id,'teaching.students.read') AND (e.class_session_id IS NULL OR public.can_access_class_session(cs.id,'teaching.class_sessions.read'))
     ORDER BY distance,nearest_date,nearest_id,h.report_date DESC,h.id DESC LIMIT v_limit+1
   ) x;
   RETURN jsonb_build_object('items',CASE WHEN jsonb_array_length(v_items)>v_limit THEN v_items-(v_limit) ELSE v_items END,'next_cursor',CASE WHEN jsonb_array_length(v_items)>v_limit THEN CASE WHEN v_scope IS NOT NULL THEN 'h1|'||v_scope||'|' ELSE '' END||(v_items->(v_limit-1)->>'report_date')||'|'||(v_items->(v_limit-1)->>'id') END);
 END IF;
 SELECT * INTO h FROM public.enrollment_history_reports WHERE id=(p_input->>'history_id')::uuid FOR UPDATE;
 IF h.id IS NULL THEN RAISE EXCEPTION 'NOT_FOUND'; END IF;
 IF NOT public.can_access_enrollment(h.enrollment_id,'teaching.enrollments.read') OR NOT public.can_access_enrollment(h.enrollment_id,'teaching.reports.read') THEN RAISE EXCEPTION 'PERMISSION_DENIED'; END IF;
 IF p_operation='candidates' THEN
   SELECT COALESCE(jsonb_agg(x.row ORDER BY x.id),'[]') INTO v_items FROM (
    SELECT o.id,jsonb_build_object('id',o.id,'class_session_id',o.class_session_id,'occurrence_date',o.occurrence_date,'class_name',s.name,'start_time',o.original_start_time,'end_time',o.original_end_time) row
    FROM public.class_occurrences o JOIN public.class_sessions s ON s.id=o.class_session_id
    WHERE o.occurrence_date=h.report_date AND o.status<>'cancelled' AND public.can_access_class_session(s.id,'teaching.occurrences.read')
      AND public.history_occurrence_eligible(h.enrollment_id,o.id)
      AND (p_input->>'cursor' IS NULL OR o.id>(p_input->>'cursor')::uuid)
    ORDER BY o.id LIMIT v_limit+1
   ) x;
   RETURN jsonb_build_object('items',CASE WHEN jsonb_array_length(v_items)>v_limit THEN v_items-v_limit ELSE v_items END,'next_cursor',CASE WHEN jsonb_array_length(v_items)>v_limit THEN v_items->(v_limit-1)->>'id' END);
 END IF;
 IF p_operation NOT IN ('bind-preview','bind-apply') THEN RAISE EXCEPTION 'INVALID_IMPORT'; END IF;
 IF COALESCE((p_input->>'history_version')::integer,0)<1 OR p_input->>'key' IS NULL THEN RAISE EXCEPTION 'INVALID_IMPORT'; END IF;
 IF p_input ? 'include_fields' AND (jsonb_typeof(p_input->'include_fields') IS DISTINCT FROM 'array' OR jsonb_array_length(p_input->'include_fields')>11 OR EXISTS(SELECT 1 FROM jsonb_array_elements_text(p_input->'include_fields') f WHERE f NOT IN ('lesson_id','is_completed','progress_letter','attendance_status','absence_reason','class_participation','classroom_behavior','content','contact_notes','class_notes','external_link'))) THEN RAISE EXCEPTION 'INVALID_IMPORT'; END IF;
 SELECT * INTO v_enrollment FROM public.enrollments WHERE id=h.enrollment_id FOR SHARE;
 IF h.lesson_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.lessons WHERE id=h.lesson_id AND course_id=v_enrollment.course_id) THEN RAISE EXCEPTION 'INVALID_REFERENCE'; END IF;
 -- Replay checks precede mutable version checks. A lost response can safely be recovered.
 v_fingerprint:=md5(p_input::text);
 SELECT * INTO b FROM public.enrollment_history_bindings WHERE user_id=auth.uid() AND operation_key=(p_input->>'key')::uuid FOR UPDATE;
 IF b.operation_key IS NOT NULL AND b.fingerprint<>v_fingerprint THEN RAISE EXCEPTION 'IDEMPOTENCY_CONFLICT'; END IF;
 IF b.result IS NOT NULL THEN RETURN b.result; END IF;
 SELECT * INTO o FROM public.class_occurrences WHERE id=(p_input->>'class_occurrence_id')::uuid FOR UPDATE;
 IF o.id IS NULL OR o.occurrence_date<>h.report_date OR o.status='cancelled'
   OR NOT public.history_occurrence_eligible(h.enrollment_id,o.id) THEN RAISE EXCEPTION 'INVALID_REFERENCE'; END IF;
 IF NOT public.can_access_class_session(o.class_session_id,'teaching.occurrences.read') THEN RAISE EXCEPTION 'PERMISSION_DENIED'; END IF;
 IF h.version<>(p_input->>'history_version')::integer THEN RAISE EXCEPTION 'VERSION_CONFLICT'; END IF;
 SELECT * INTO r FROM public.occurrence_reports WHERE enrollment_id=h.enrollment_id AND class_occurrence_id=o.id FOR UPDATE;
 IF h.linked_report_id IS NOT NULL AND h.linked_report_id IS DISTINCT FROM r.id THEN RAISE EXCEPTION 'HISTORY_ALREADY_LINKED'; END IF;
 IF r.id IS NULL THEN
   IF NOT public.can_create_occurrence_report(h.enrollment_id,o.id) THEN RAISE EXCEPTION 'PERMISSION_DENIED'; END IF;
 ELSE
   IF NOT public.can_access_report(r.id,'teaching.reports.read') OR NOT public.can_mutate_occurrence_report(r.id,'teaching.reports.update') THEN RAISE EXCEPTION 'PERMISSION_DENIED'; END IF;
 END IF;
 v_patch:='{}';v_conflicts:='[]';
 FOR v_row IN SELECT jsonb_build_object('key',k,'value',to_jsonb(h)->k) FROM unnest(ARRAY['lesson_id','is_completed','progress_letter','attendance_status','absence_reason','class_participation','classroom_behavior','content','contact_notes','class_notes','external_link']) k WHERE p_input->'include_fields' IS NULL OR p_input->'include_fields' ? k LOOP
   IF v_row->'value'<>'null'::jsonb AND (r.id IS NULL OR to_jsonb(r)->(v_row->>'key') IS DISTINCT FROM v_row->'value') THEN
     IF r.id IS NOT NULL AND to_jsonb(r)->(v_row->>'key')<>'null'::jsonb AND to_jsonb(r)->>(v_row->>'key')<>'' THEN
       v_conflicts:=v_conflicts||jsonb_build_array(jsonb_build_object('field',v_row->>'key','before',to_jsonb(r)->(v_row->>'key'),'after',v_row->'value'));
       IF NOT COALESCE(p_input->'overwrite','[]') ? (v_row->>'key') THEN CONTINUE; END IF;
     END IF;
     IF v_row->>'key'='class_notes' AND NOT COALESCE((p_input->>'include_internal')::boolean,false) THEN CONTINUE; END IF;
     v_patch:=v_patch||jsonb_build_object(v_row->>'key',v_row->'value');
   END IF;
 END LOOP;
 v_context:=jsonb_build_object('history_version',h.version,'report_id',r.id,'report_version',r.version,'occurrence',to_jsonb(o),'enrollment',public.web_extension_target('enrollment',h.enrollment_id),'patch',v_patch,'conflicts',v_conflicts);
 IF p_operation='bind-preview' THEN
   INSERT INTO public.enrollment_history_bindings(user_id,operation_key,fingerprint,preview) VALUES(auth.uid(),(p_input->>'key')::uuid,v_fingerprint,v_context)
    ON CONFLICT(user_id,operation_key) DO UPDATE SET preview=EXCLUDED.preview;
   RETURN v_context;
 END IF;
 IF b.operation_key IS NULL OR b.preview IS DISTINCT FROM v_context THEN RAISE EXCEPTION 'PREVIEW_STALE'; END IF;
 IF v_patch='{}' AND (r.id IS NULL OR (p_input ? 'include_fields' AND jsonb_array_length(p_input->'include_fields')=0)) THEN
   v_context:=jsonb_build_object('history_id',h.id,'status','skipped','classification','skipped','reason','all_fields_excluded');
   UPDATE public.enrollment_history_bindings SET result=v_context WHERE user_id=auth.uid() AND operation_key=(p_input->>'key')::uuid;
   RETURN v_context;
 END IF;
 IF r.id IS NULL THEN
   INSERT INTO public.occurrence_reports(enrollment_id,class_occurrence_id,content,version) VALUES(h.enrollment_id,o.id,'',1) RETURNING * INTO r;
 END IF;
 -- The source lesson becomes the primary one. A lesson already there as a secondary
 -- entry only swaps places with the old primary, which is never overwritten.
 IF v_patch ? 'lesson_id' AND jsonb_array_length(COALESCE(r.lesson_entries,'[]'::jsonb))>0 THEN
   SELECT COALESCE(jsonb_agg(x.value ORDER BY x.n),'[]'::jsonb) INTO v_entries FROM jsonb_array_elements(r.lesson_entries) WITH ORDINALITY x(value,n);
   SELECT (x.value->>'id')::uuid INTO v_entry_id FROM jsonb_array_elements(v_entries) x(value)
     WHERE x.value->>'enrollment_id'=h.enrollment_id::text AND x.value->>'lesson_id'=v_patch->>'lesson_id';
   IF v_entry_id IS NULL THEN
     v_entry_id:=gen_random_uuid();
     v_entries:=v_entries||jsonb_build_array(jsonb_build_object('id',v_entry_id,'enrollment_id',h.enrollment_id,
       'course_id',(SELECT e.course_id FROM public.enrollments e WHERE e.id=h.enrollment_id),'lesson_id',v_patch->'lesson_id','is_completed',false,'progress_letter',NULL));
   END IF;
   SELECT jsonb_agg(CASE WHEN x.value->>'id'<>v_entry_id::text THEN x.value ELSE x.value
       || CASE WHEN h.is_completed IS NOT NULL AND COALESCE(p_input->'include_fields' ? 'is_completed',true) THEN jsonb_build_object('is_completed',h.is_completed) ELSE '{}'::jsonb END
       || CASE WHEN h.progress_letter IS NOT NULL AND COALESCE(p_input->'include_fields' ? 'progress_letter',true) THEN jsonb_build_object('progress_letter',h.progress_letter) ELSE '{}'::jsonb END
     END ORDER BY x.n) INTO v_entries FROM jsonb_array_elements(v_entries) WITH ORDINALITY x(value,n);
   v_patch:=(v_patch-'lesson_id'-'is_completed'-'progress_letter')||jsonb_build_object('lesson_entries',v_entries,'primary_lesson_entry_id',v_entry_id);
 END IF;
 IF v_patch ? 'content' THEN v_patch:=v_patch||jsonb_build_object('content_document',NULL); END IF;
 IF v_patch ? 'contact_notes' THEN v_patch:=v_patch||jsonb_build_object('contact_notes_document',NULL); END IF;
 IF v_patch ? 'class_notes' THEN v_patch:=v_patch||jsonb_build_object('class_notes_document',NULL); END IF;
 IF v_patch<>'{}' THEN PERFORM public.apply_occurrence_report_lifecycle(r.id,r.version,v_patch,auth.uid(),'update'); END IF;
 UPDATE public.enrollment_history_reports SET linked_report_id=r.id,version=version+1,updated_at=now() WHERE id=h.id;
 v_context:=jsonb_build_object('history_id',h.id,'report_id',r.id,'status','linked','classification',CASE WHEN b.preview->>'report_id' IS NULL THEN 'added' WHEN v_patch='{}' THEN 'unchanged' ELSE 'updated' END,'preserved_fields',COALESCE((SELECT jsonb_agg(x) FROM jsonb_array_elements(v_conflicts) x WHERE NOT COALESCE(p_input->'overwrite','[]') ? (x->>'field')),'[]'));
 UPDATE public.enrollment_history_bindings SET result=v_context WHERE user_id=auth.uid() AND operation_key=(p_input->>'key')::uuid;
 RETURN v_context;
END $_$;

CREATE OR REPLACE FUNCTION public.web_extension_workspace_before_stale_diagnostics(p_token_id uuid, p_token_hash text, p_operation text, p_input jsonb) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public'
    AS $_$
DECLARE
  v_result jsonb; v_job public.web_extension_import_jobs; v_batch public.web_extension_import_batches;
  v_row jsonb; v_data jsonb; v_meta jsonb; v_enrollment public.enrollments;
  v_occurrence public.class_occurrences; v_report public.occurrence_reports; v_history public.enrollment_history_reports;
  v_patch jsonb; v_value jsonb; v_field text; v_expected text; v_actual text;
  v_entry_meta jsonb; v_entries jsonb; v_next_entries jsonb; v_entry jsonb; v_entry_data jsonb;
  v_entry_id uuid; v_expected_entry_id uuid; v_entry_found boolean; v_entry_changed boolean; v_current_value jsonb;
  v_target_course_id uuid; v_target_lesson_id uuid; v_primary_entry_id uuid;
  v_rows jsonb:='[]'::jsonb; v_reconciliations jsonb:='[]'::jsonb; v_reconciliation jsonb;
  v_allowed text[]:=ARRAY['lesson_id','is_completed','progress_letter','attendance_status','absence_reason','class_participation','classroom_behavior','content','contact_notes','class_notes','external_link'];
  v_source_id text; v_version_key text; v_previous_status text;
  v_user uuid;
  v_check_row jsonb; v_check_data jsonb; v_check_meta jsonb;
  v_check_enrollment public.enrollments; v_check_occurrence public.class_occurrences;
  v_check_report public.occurrence_reports; v_check_history public.enrollment_history_reports;
  v_check_expected text; v_check_actual text;
BEGIN
  IF p_operation NOT IN ('preview','apply') OR jsonb_typeof(p_input->'rows') IS DISTINCT FROM 'array' OR NOT EXISTS(SELECT 1 FROM jsonb_array_elements(p_input->'rows') x WHERE x ? 'history_reconciliation') THEN
    RETURN public.web_extension_workspace_before_history_reconciliation(p_token_id,p_token_hash,p_operation,p_input);
  END IF;

  SELECT * INTO v_job FROM public.web_extension_import_jobs WHERE id=(p_input->>'job_id')::uuid;
  SELECT * INTO v_batch FROM public.web_extension_import_batches WHERE job_id=v_job.id AND batch_key=(p_input->>'key')::uuid;
  v_previous_status:=v_batch.status;
  IF p_operation='apply' AND v_previous_status IS DISTINCT FROM 'applied' THEN
    SELECT user_id INTO v_user FROM public.web_extension_tokens
      WHERE id=p_token_id AND token_hash=p_token_hash AND revoked_at IS NULL AND expires_at>now();
    IF v_user IS NULL THEN RAISE EXCEPTION 'INVALID_TOKEN'; END IF;
    PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',v_user,'role','authenticated')::text,true);
    PERFORM set_config('request.jwt.claim.sub',v_user::text,true);
    PERFORM set_config('request.jwt.claim.role','authenticated',true);
    SELECT * INTO v_job FROM public.web_extension_import_jobs WHERE id=v_job.id FOR UPDATE;
    SELECT * INTO v_batch FROM public.web_extension_import_batches WHERE job_id=v_job.id AND batch_key=(p_input->>'key')::uuid FOR UPDATE;
    FOR v_check_row IN SELECT value FROM jsonb_array_elements(p_input->'rows') LOOP
      IF NOT v_check_row ? 'history_reconciliation' THEN CONTINUE; END IF;
      IF v_check_row->'record'->>'kind'<>'history_report' THEN RAISE EXCEPTION 'INVALID_IMPORT'; END IF;
      v_check_meta:=v_check_row->'history_reconciliation';v_check_data:=v_check_row->'record'->'data';
      IF EXISTS(SELECT 1 FROM jsonb_object_keys(v_check_meta) k WHERE k NOT IN ('key','class_occurrence_id','report_id','reconfirm_occurrence','lesson_entry','include_fields','overwrite','include_internal'))
        OR jsonb_typeof(v_check_meta->'include_fields') IS DISTINCT FROM 'array'
        OR jsonb_typeof(v_check_meta->'overwrite') IS DISTINCT FROM 'array'
        OR EXISTS(SELECT 1 FROM jsonb_array_elements_text(v_check_meta->'include_fields') f WHERE NOT f=ANY(ARRAY['lesson_id','is_completed','progress_letter','attendance_status','absence_reason','class_participation','classroom_behavior','content','contact_notes','class_notes','external_link']))
        OR EXISTS(SELECT 1 FROM jsonb_array_elements_text(v_check_meta->'overwrite') f WHERE NOT f=ANY(ARRAY['lesson_id','is_completed','progress_letter','attendance_status','absence_reason','class_participation','classroom_behavior','content','contact_notes','class_notes','external_link'])) THEN RAISE EXCEPTION 'INVALID_IMPORT'; END IF;
      SELECT * INTO v_check_enrollment FROM public.enrollments WHERE id=(v_check_data->>'enrollment_id')::uuid FOR UPDATE;
      SELECT * INTO v_check_occurrence FROM public.class_occurrences WHERE id=(v_check_meta->>'class_occurrence_id')::uuid FOR KEY SHARE;
      PERFORM public.assert_extension_history_reconciliation_target(
         (v_check_row->>'target_id')::uuid,(v_check_meta->>'report_id')::uuid,v_check_enrollment.id,v_check_occurrence.id,v_check_meta,v_check_data);
       IF v_check_enrollment.id IS NULL OR v_check_occurrence.id IS NULL
        OR v_check_occurrence.status='cancelled'
        OR (v_check_occurrence.occurrence_date<>(v_check_data->>'report_date')::date AND NOT (
          COALESCE((v_check_meta->>'reconfirm_occurrence')::boolean,false)
          AND v_check_meta->>'report_id' IS NOT NULL
          AND EXISTS(SELECT 1 FROM public.enrollment_history_reports history WHERE history.id=(v_check_row->>'target_id')::uuid AND history.linked_report_id=(v_check_meta->>'report_id')::uuid)
        ))
        OR (NOT (COALESCE((v_check_meta->>'reconfirm_occurrence')::boolean,false)
          AND v_check_meta->>'report_id' IS NOT NULL
          AND EXISTS(SELECT 1 FROM public.enrollment_history_reports history WHERE history.id=(v_check_row->>'target_id')::uuid AND history.linked_report_id=(v_check_meta->>'report_id')::uuid))
          AND NOT public.history_occurrence_eligible(v_check_enrollment.id,v_check_occurrence.id)
          AND NOT EXISTS (
            SELECT 1 FROM public.occurrence_reports candidate
            JOIN public.enrollments anchor ON anchor.id=candidate.enrollment_id
            JOIN public.courses anchor_course ON anchor_course.id=anchor.course_id
            JOIN public.courses target_course ON target_course.id=v_check_enrollment.course_id
            WHERE candidate.id=(v_check_meta->>'report_id')::uuid
              AND candidate.class_occurrence_id=v_check_occurrence.id
              AND anchor.student_id=v_check_enrollment.student_id
              AND anchor_course.teaching_id=target_course.teaching_id
              AND public.history_occurrence_eligible(anchor.id,v_check_occurrence.id)
          ))
        OR NOT public.can_access_enrollment(v_check_enrollment.id,'teaching.enrollments.read')
        OR NOT public.can_access_class_session(v_check_occurrence.class_session_id,'teaching.occurrences.read') THEN RAISE EXCEPTION 'INVALID_REFERENCE'; END IF;
      IF v_check_data ? 'lesson_id' AND NOT EXISTS(SELECT 1 FROM public.lessons WHERE id=(v_check_data->>'lesson_id')::uuid AND course_id=v_check_enrollment.course_id) THEN RAISE EXCEPTION 'INVALID_REFERENCE'; END IF;
      SELECT * INTO v_check_history FROM public.enrollment_history_reports WHERE id=(v_check_row->>'target_id')::uuid FOR UPDATE;
      IF v_check_meta->>'report_id' IS NOT NULL THEN
        SELECT * INTO v_check_report FROM public.occurrence_reports
        WHERE id=(v_check_meta->>'report_id')::uuid AND class_occurrence_id=v_check_occurrence.id FOR UPDATE;
      ELSIF v_check_history.linked_report_id IS NOT NULL THEN
        SELECT * INTO v_check_report FROM public.occurrence_reports
        WHERE id=v_check_history.linked_report_id AND class_occurrence_id=v_check_occurrence.id FOR UPDATE;
      ELSE
        SELECT * INTO v_check_report FROM public.occurrence_reports WHERE enrollment_id=v_check_enrollment.id AND class_occurrence_id=v_check_occurrence.id FOR UPDATE;
      END IF;
      IF v_check_history.linked_report_id IS NOT NULL AND v_check_history.linked_report_id IS DISTINCT FROM v_check_report.id THEN RAISE EXCEPTION 'HISTORY_ALREADY_LINKED'; END IF;
      IF v_check_report.id IS NULL THEN
        IF NOT public.can_create_occurrence_report(v_check_enrollment.id,v_check_occurrence.id) THEN RAISE EXCEPTION 'PERMISSION_DENIED'; END IF;
      ELSIF NOT public.can_access_report(v_check_report.id,'teaching.reports.read') OR NOT public.can_mutate_occurrence_report(v_check_report.id,'teaching.reports.update') THEN RAISE EXCEPTION 'PERMISSION_DENIED'; END IF;
      v_version_key:='history_reconciliation:'||(v_check_row->>'source_id');
      v_check_expected:=v_batch.target_versions->>v_version_key;
      v_check_actual:=CASE WHEN v_check_report.id IS NULL THEN 'new' ELSE v_check_report.id::text||':'||v_check_report.version::text END;
      IF v_check_expected IS NULL
        OR (v_check_expected='new' AND v_check_report.id IS NOT NULL AND NOT public.web_extension_import_report_effect_matches(v_job.id,v_check_enrollment.id,v_check_occurrence.id,v_check_report.id))
        OR (v_check_expected<>'new' AND v_check_expected IS DISTINCT FROM v_check_actual) THEN
        RAISE EXCEPTION USING MESSAGE='PREVIEW_STALE',DETAIL=jsonb_build_object(
          'diagnostic_source','version_check','kind','history_report','source_id',v_check_row->>'source_id',
          'field','occurrence_report_version','reason','OCCURRENCE_REPORT_VERSION_CHANGED',
          'expected_version',v_check_expected,'actual_version',v_check_actual
        )::text;
      END IF;
    END LOOP;
    PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',v_user,'role','service_role')::text,true);
    PERFORM set_config('request.jwt.claim.role','service_role',true);
  END IF;
  v_result:=public.web_extension_workspace_before_history_reconciliation(p_token_id,p_token_hash,p_operation,p_input);
  -- An applied key is returned idempotently by the legacy function. Its result
  -- already contains the reconciliation receipt from the first application.
  IF v_previous_status='applied' THEN RETURN v_result; END IF;
  SELECT * INTO v_batch FROM public.web_extension_import_batches WHERE job_id=v_job.id AND batch_key=(p_input->>'key')::uuid FOR UPDATE;

  IF p_operation='apply' THEN
    PERFORM set_config('edulog.import_job_id',v_job.id::text,true);
    PERFORM set_config('edulog.import_batch_key',(p_input->>'key'),true);
  END IF;
  FOR v_row IN SELECT value FROM jsonb_array_elements(p_input->'rows') LOOP
    IF NOT v_row ? 'history_reconciliation' THEN
      IF p_operation='preview' THEN v_rows:=v_rows||jsonb_build_array((SELECT value FROM jsonb_array_elements(v_result->'rows') WHERE value->>'source_id'=v_row->>'source_id' LIMIT 1)); END IF;
      CONTINUE;
    END IF;
    IF v_row->'record'->>'kind'<>'history_report' THEN RAISE EXCEPTION 'INVALID_IMPORT'; END IF;
    v_meta:=v_row->'history_reconciliation';v_data:=v_row->'record'->'data';v_source_id:=v_row->>'source_id';
    IF EXISTS(SELECT 1 FROM jsonb_object_keys(v_meta) k WHERE k NOT IN ('key','class_occurrence_id','report_id','reconfirm_occurrence','lesson_entry','include_fields','overwrite','include_internal'))
      OR jsonb_typeof(v_meta->'include_fields') IS DISTINCT FROM 'array' OR jsonb_typeof(v_meta->'overwrite') IS DISTINCT FROM 'array'
      OR EXISTS(SELECT 1 FROM jsonb_array_elements_text(v_meta->'include_fields') f WHERE NOT f=ANY(v_allowed))
      OR EXISTS(SELECT 1 FROM jsonb_array_elements_text(v_meta->'overwrite') f WHERE NOT f=ANY(v_allowed)) THEN RAISE EXCEPTION 'INVALID_IMPORT'; END IF;
    SELECT * INTO v_enrollment FROM public.enrollments WHERE id=(v_data->>'enrollment_id')::uuid;
    SELECT * INTO v_occurrence FROM public.class_occurrences WHERE id=(v_meta->>'class_occurrence_id')::uuid;
    PERFORM public.assert_extension_history_reconciliation_target(
        (v_row->>'target_id')::uuid,(v_meta->>'report_id')::uuid,v_enrollment.id,v_occurrence.id,v_meta,v_data);
      IF v_enrollment.id IS NULL OR v_occurrence.id IS NULL OR v_occurrence.status='cancelled'
       OR (v_occurrence.occurrence_date<>(v_data->>'report_date')::date AND NOT (
         COALESCE((v_meta->>'reconfirm_occurrence')::boolean,false) AND v_meta->>'report_id' IS NOT NULL
         AND EXISTS(SELECT 1 FROM public.enrollment_history_reports history WHERE history.id=(v_row->>'target_id')::uuid AND history.linked_report_id=(v_meta->>'report_id')::uuid)
       ))
       OR (NOT (COALESCE((v_meta->>'reconfirm_occurrence')::boolean,false) AND v_meta->>'report_id' IS NOT NULL
         AND EXISTS(SELECT 1 FROM public.enrollment_history_reports history WHERE history.id=(v_row->>'target_id')::uuid AND history.linked_report_id=(v_meta->>'report_id')::uuid))
         AND NOT public.history_occurrence_eligible(v_enrollment.id,v_occurrence.id)
         AND NOT EXISTS(SELECT 1 FROM public.occurrence_reports candidate
           JOIN public.enrollments anchor ON anchor.id=candidate.enrollment_id
           JOIN public.courses anchor_course ON anchor_course.id=anchor.course_id
           JOIN public.courses target_course ON target_course.id=v_enrollment.course_id
           WHERE candidate.id=(v_meta->>'report_id')::uuid AND candidate.class_occurrence_id=v_occurrence.id
             AND anchor.student_id=v_enrollment.student_id AND anchor_course.teaching_id=target_course.teaching_id
             AND public.history_occurrence_eligible(anchor.id,v_occurrence.id))) THEN RAISE EXCEPTION 'INVALID_REFERENCE'; END IF;
    IF NOT public.can_access_enrollment(v_enrollment.id,'teaching.enrollments.read') OR NOT public.can_access_class_session(v_occurrence.class_session_id,'teaching.occurrences.read') THEN RAISE EXCEPTION 'PERMISSION_DENIED'; END IF;
    IF v_data ? 'lesson_id' AND NOT EXISTS(SELECT 1 FROM public.lessons WHERE id=(v_data->>'lesson_id')::uuid AND course_id=v_enrollment.course_id) THEN RAISE EXCEPTION 'INVALID_REFERENCE'; END IF;
    SELECT * INTO v_history FROM public.enrollment_history_reports WHERE id=(v_row->>'target_id')::uuid;
    IF v_meta->>'report_id' IS NOT NULL THEN
       SELECT * INTO v_report FROM public.occurrence_reports WHERE id=(v_meta->>'report_id')::uuid AND class_occurrence_id=v_occurrence.id;
     ELSIF v_history.linked_report_id IS NOT NULL THEN
       SELECT * INTO v_report FROM public.occurrence_reports WHERE id=v_history.linked_report_id AND class_occurrence_id=v_occurrence.id;
     ELSE
       SELECT * INTO v_report FROM public.occurrence_reports candidate
       WHERE candidate.class_occurrence_id=v_occurrence.id AND (
         candidate.enrollment_id=v_enrollment.id
         OR EXISTS(SELECT 1 FROM jsonb_array_elements(COALESCE(candidate.lesson_entries,'[]'::jsonb)) entry(value) WHERE entry.value->>'enrollment_id'=v_enrollment.id::text)
         OR EXISTS(SELECT 1 FROM public.enrollments anchor JOIN public.courses anchor_course ON anchor_course.id=anchor.course_id JOIN public.courses target_course ON target_course.id=v_enrollment.course_id
           WHERE anchor.id=candidate.enrollment_id AND anchor.student_id=v_enrollment.student_id AND anchor_course.teaching_id=target_course.teaching_id AND public.history_occurrence_eligible(anchor.id,v_occurrence.id))
       ) ORDER BY (candidate.enrollment_id=v_enrollment.id) DESC,candidate.id LIMIT 1;
     END IF;
    IF v_history.linked_report_id IS NOT NULL AND v_history.linked_report_id IS DISTINCT FROM v_report.id THEN RAISE EXCEPTION 'HISTORY_ALREADY_LINKED'; END IF;
    IF v_report.id IS NULL THEN
      IF NOT public.can_create_occurrence_report(v_enrollment.id,v_occurrence.id) THEN RAISE EXCEPTION 'PERMISSION_DENIED'; END IF;
    ELSIF NOT public.can_access_report(v_report.id,'teaching.reports.read') OR NOT public.can_mutate_occurrence_report(v_report.id,'teaching.reports.update') THEN RAISE EXCEPTION 'PERMISSION_DENIED'; END IF;
    v_patch:='{}'::jsonb;v_reconciliation:='[]'::jsonb;
    v_entry_meta:=v_meta->'lesson_entry';v_entries:=COALESCE(v_report.lesson_entries,'[]'::jsonb);v_entry_found:=false;v_entry_changed:=false;v_entry_id:=NULL;v_entry_data:=NULL;
    IF v_entry_meta IS NOT NULL THEN
      IF jsonb_typeof(v_entry_meta) IS DISTINCT FROM 'object'
        OR EXISTS(SELECT 1 FROM jsonb_object_keys(v_entry_meta) key WHERE key NOT IN ('enrollment_id','course_id','lesson_id','entry_id'))
        OR (v_entry_meta->>'enrollment_id') IS DISTINCT FROM v_enrollment.id::text
        OR (v_entry_meta->>'course_id') IS DISTINCT FROM v_enrollment.course_id::text
        OR (v_entry_meta->>'lesson_id') IS NULL
        OR (v_data ? 'lesson_id' AND (v_data->>'lesson_id') IS DISTINCT FROM v_entry_meta->>'lesson_id')
        OR (v_entry_meta->>'entry_id' IS NOT NULL AND (v_entry_meta->>'entry_id') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$') THEN RAISE EXCEPTION 'INVALID_REPORT_LESSON_ENTRY'; END IF;
      v_target_course_id:=(v_entry_meta->>'course_id')::uuid;v_target_lesson_id:=(v_entry_meta->>'lesson_id')::uuid;
      IF NOT EXISTS(SELECT 1 FROM public.lessons lesson WHERE lesson.id=v_target_lesson_id AND lesson.course_id=v_target_course_id) THEN RAISE EXCEPTION 'INVALID_REFERENCE'; END IF;
      IF v_entry_meta->>'entry_id' IS NOT NULL THEN v_expected_entry_id:=(v_entry_meta->>'entry_id')::uuid; ELSE v_expected_entry_id:=NULL; END IF;
      FOR v_entry IN SELECT value FROM jsonb_array_elements(v_entries) LOOP
        IF v_entry->>'enrollment_id'=v_enrollment.id::text AND v_entry->>'course_id'=v_target_course_id::text AND v_entry->>'lesson_id'=v_target_lesson_id::text THEN
          v_entry_found:=true;v_entry_id:=(v_entry->>'id')::uuid;v_entry_data:=v_entry;
        END IF;
      END LOOP;
      IF (v_entry_found AND v_entry_id IS DISTINCT FROM v_expected_entry_id) OR (NOT v_entry_found AND v_expected_entry_id IS NOT NULL) THEN RAISE EXCEPTION 'PREVIEW_STALE'; END IF;
      IF NOT v_entry_found THEN
        v_entry_id:=gen_random_uuid();v_entry_data:=jsonb_build_object('id',v_entry_id,'enrollment_id',v_enrollment.id,'course_id',v_target_course_id,'lesson_id',v_target_lesson_id,'is_completed',false,'progress_letter',NULL);v_entry_changed:=true;
      END IF;
    END IF;
    FOR v_field IN SELECT jsonb_array_elements_text(v_meta->'include_fields') LOOP
      IF v_field='class_notes' AND NOT COALESCE((v_meta->>'include_internal')::boolean,false) THEN CONTINUE; END IF;
      IF v_entry_meta IS NOT NULL AND v_field IN ('lesson_id','is_completed','progress_letter') THEN
        IF v_field='lesson_id' THEN v_value:=to_jsonb(v_target_lesson_id); ELSE IF NOT v_data ? v_field THEN CONTINUE; END IF;v_value:=v_data->v_field; END IF;
        v_current_value:=v_entry_data->v_field;
        IF v_entry_found AND v_current_value IS DISTINCT FROM v_value AND v_current_value IS NOT NULL AND v_current_value<>'null'::jsonb AND v_current_value #>> '{}'<>'' AND NOT COALESCE(v_meta->'overwrite' ? v_field,false) THEN
          v_reconciliation:=v_reconciliation||jsonb_build_array(jsonb_build_object('field',v_field,'status','preserved'));
        ELSE
          IF v_current_value IS DISTINCT FROM v_value THEN v_entry_changed:=true; END IF;
          v_entry_data:=v_entry_data||jsonb_build_object(v_field,v_value);
          v_reconciliation:=v_reconciliation||jsonb_build_array(jsonb_build_object('field',v_field,'status',CASE WHEN v_current_value IS DISTINCT FROM v_value THEN 'updated' ELSE 'unchanged' END));
        END IF;
        CONTINUE;
      END IF;
      IF NOT v_data ? v_field THEN CONTINUE; END IF;
      v_value:=v_data->v_field;
      IF v_report.id IS NOT NULL AND to_jsonb(v_report)->v_field IS DISTINCT FROM v_value AND to_jsonb(v_report)->v_field IS NOT NULL AND to_jsonb(v_report)->>v_field<>'' AND NOT COALESCE(v_meta->'overwrite' ? v_field,false) THEN
        v_reconciliation:=v_reconciliation||jsonb_build_array(jsonb_build_object('field',v_field,'status','preserved'));
      ELSE
        v_patch:=v_patch||jsonb_build_object(v_field,v_value);
        v_reconciliation:=v_reconciliation||jsonb_build_array(jsonb_build_object('field',v_field,'status',CASE WHEN v_report.id IS NULL OR to_jsonb(v_report)->v_field IS DISTINCT FROM v_value THEN 'updated' ELSE 'unchanged' END));
      END IF;
    END LOOP;
    -- The source lesson becomes primary; the old primary stays as a secondary entry.
    IF v_entry_meta IS NOT NULL AND v_meta->'include_fields' ? 'lesson_id' AND v_report.primary_lesson_entry_id IS DISTINCT FROM v_entry_id THEN v_entry_changed:=true; END IF;
    IF v_entry_meta IS NOT NULL AND v_entry_changed THEN
      v_next_entries:='[]'::jsonb;
      FOR v_entry IN SELECT value FROM jsonb_array_elements(v_entries) LOOP
        IF v_entry->>'id'=v_entry_id::text THEN v_next_entries:=v_next_entries||jsonb_build_array(v_entry_data);
        ELSE v_next_entries:=v_next_entries||jsonb_build_array(v_entry); END IF;
      END LOOP;
      IF NOT v_entry_found THEN v_next_entries:=v_next_entries||jsonb_build_array(v_entry_data); END IF;
      v_primary_entry_id:=v_report.primary_lesson_entry_id;
      IF v_primary_entry_id IS NULL OR v_meta->'include_fields' ? 'lesson_id' THEN v_primary_entry_id:=v_entry_id; END IF;
      v_patch:=v_patch||jsonb_build_object('lesson_entries',v_next_entries,'primary_lesson_entry_id',v_primary_entry_id);
    END IF;
    v_version_key:='history_reconciliation:'||v_source_id;
    v_actual:=CASE WHEN v_report.id IS NULL THEN 'new' ELSE v_report.id::text||':'||v_report.version::text END;
    IF p_operation='preview' THEN
      v_batch.target_versions:=jsonb_set(COALESCE(v_batch.target_versions,'{}'::jsonb),ARRAY[v_version_key],to_jsonb(v_actual),true);
      UPDATE public.web_extension_import_batches SET target_versions=v_batch.target_versions WHERE job_id=v_batch.job_id AND batch_key=v_batch.batch_key;
      v_rows:=v_rows||jsonb_build_array((SELECT value||jsonb_build_object('history_reconciliation',jsonb_build_object('occurrence_id',v_occurrence.id,'report_id',v_report.id,'report_version',v_report.version,'changes',v_reconciliation)) FROM jsonb_array_elements(v_result->'rows') WHERE value->>'source_id'=v_source_id LIMIT 1));
    ELSE
      v_expected:=v_batch.target_versions->>v_version_key;
      IF v_expected IS NULL
        OR (v_expected='new' AND v_report.id IS NOT NULL AND NOT public.web_extension_import_report_effect_matches(v_job.id,v_enrollment.id,v_occurrence.id,v_report.id))
        OR (v_expected<>'new' AND v_expected IS DISTINCT FROM v_actual) THEN
        RAISE EXCEPTION USING MESSAGE='PREVIEW_STALE',DETAIL=jsonb_build_object(
          'diagnostic_source','version_check','kind','history_report','source_id',v_source_id,
          'field','occurrence_report_version','reason','OCCURRENCE_REPORT_VERSION_CHANGED',
          'expected_version',v_expected,'actual_version',v_actual
        )::text;
      END IF;
      IF v_report.id IS NULL AND v_patch<>'{}'::jsonb THEN
        INSERT INTO public.occurrence_reports(enrollment_id,class_occurrence_id,content,version) VALUES(v_enrollment.id,v_occurrence.id,'',1) RETURNING * INTO v_report;
        PERFORM public.capture_web_extension_import_report_effect(v_job.id,(p_input->>'key')::uuid,v_report.id,true);
      END IF;
      IF v_report.id IS NOT NULL AND v_patch<>'{}'::jsonb THEN
        IF v_patch ? 'content' THEN v_patch:=v_patch||jsonb_build_object('content_document',NULL); END IF;
        IF v_patch ? 'contact_notes' THEN v_patch:=v_patch||jsonb_build_object('contact_notes_document',NULL); END IF;
        IF v_patch ? 'class_notes' THEN v_patch:=v_patch||jsonb_build_object('class_notes_document',NULL); END IF;
        v_report:=public.apply_occurrence_report_lifecycle(v_report.id,v_report.version,v_patch,auth.uid(),'update');
        PERFORM public.capture_web_extension_import_report_effect(v_job.id,(p_input->>'key')::uuid,v_report.id,false);
      END IF;
      IF v_report.id IS NOT NULL THEN
        UPDATE public.enrollment_history_reports SET linked_report_id=v_report.id,version=CASE WHEN linked_report_id IS NULL THEN version+1 ELSE version END,updated_at=now() WHERE id=(v_row->>'target_id')::uuid;
      END IF;
      v_reconciliations:=v_reconciliations||jsonb_build_array(jsonb_build_object('source_id',v_source_id,'history_id',v_row->>'target_id','report_id',v_report.id,'status',CASE WHEN v_report.id IS NULL THEN 'saved_history_only' ELSE 'linked' END,'changes',v_reconciliation));
    END IF;
  END LOOP;
  IF p_operation='preview' THEN RETURN jsonb_set(v_result,'{rows}',v_rows,true); END IF;
  v_result:=v_result||jsonb_build_object('history_reconciliations',v_reconciliations);
  UPDATE public.web_extension_import_batches SET result=v_result WHERE job_id=v_batch.job_id AND batch_key=v_batch.batch_key;
  RETURN v_result;
END $_$;

NOTIFY pgrst, 'reload schema';
