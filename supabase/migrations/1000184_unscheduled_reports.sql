-- Unscheduled reports.
--
-- Source-site reports that match no class occurrence stay in
-- enrollment_history_reports. The app now lists them with the ordinary reports
-- of the enrollment (tagged "unscheduled", not counted for attendance) and lets
-- teachers edit them in place. This adds the version-checked edit operation.
-- Binding to an occurrence still goes through enrollment_history_access.

BEGIN;

CREATE OR REPLACE FUNCTION public.update_enrollment_history_report(p_input jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE
  v_row public.enrollment_history_reports;
  v_enrollment public.enrollments;
  v_fields jsonb := COALESCE(p_input->'fields', '{}'::jsonb);
  v_allowed text[] := ARRAY['lesson_id','is_completed','progress_letter','attendance_status','absence_reason',
    'class_participation','classroom_behavior','content','contact_notes','class_notes','external_link'];
  v_key text;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'AUTHENTICATION_REQUIRED'; END IF;
  IF jsonb_typeof(v_fields) IS DISTINCT FROM 'object' THEN RAISE EXCEPTION 'INVALID_ARGUMENT_FIELDS'; END IF;
  FOR v_key IN SELECT jsonb_object_keys(v_fields) LOOP
    IF NOT v_key = ANY(v_allowed) THEN RAISE EXCEPTION 'INVALID_ARGUMENT_FIELD'; END IF;
  END LOOP;

  SELECT * INTO v_row FROM public.enrollment_history_reports
    WHERE id = (p_input->>'history_id')::uuid FOR UPDATE;
  IF v_row.id IS NULL THEN RAISE EXCEPTION 'HISTORY_NOT_FOUND'; END IF;
  IF NOT public.can_access_enrollment(v_row.enrollment_id, 'teaching.enrollments.read')
    OR NOT public.can_access_enrollment(v_row.enrollment_id, 'teaching.reports.update') THEN
    RAISE EXCEPTION 'PERMISSION_DENIED';
  END IF;
  IF v_row.linked_report_id IS NOT NULL THEN RAISE EXCEPTION 'HISTORY_ALREADY_LINKED_CONFLICT'; END IF;
  IF v_row.version IS DISTINCT FROM (p_input->>'history_version')::integer THEN RAISE EXCEPTION 'VERSION_CONFLICT'; END IF;

  SELECT * INTO v_enrollment FROM public.enrollments WHERE id = v_row.enrollment_id;
  IF v_fields ? 'lesson_id' AND v_fields->>'lesson_id' IS NOT NULL
    AND NOT EXISTS(SELECT 1 FROM public.lessons l WHERE l.id = (v_fields->>'lesson_id')::uuid AND l.course_id = v_enrollment.course_id) THEN
    RAISE EXCEPTION 'INVALID_REFERENCE';
  END IF;
  IF v_fields ? 'progress_letter' AND v_fields->>'progress_letter' IS NOT NULL AND v_fields->>'progress_letter' !~ '^[A-Z]$' THEN
    RAISE EXCEPTION 'INVALID_PROGRESS_LETTER';
  END IF;
  IF v_fields ? 'external_link' AND NULLIF(v_fields->>'external_link', '') IS NOT NULL
    AND v_fields->>'external_link' !~* '^https?://' THEN
    RAISE EXCEPTION 'INVALID_EXTERNAL_LINK';
  END IF;

  UPDATE public.enrollment_history_reports h SET
    lesson_id = CASE WHEN v_fields ? 'lesson_id' THEN (v_fields->>'lesson_id')::uuid ELSE h.lesson_id END,
    is_completed = CASE WHEN v_fields ? 'is_completed' THEN (v_fields->>'is_completed')::boolean ELSE h.is_completed END,
    progress_letter = CASE WHEN v_fields ? 'progress_letter' THEN NULLIF(v_fields->>'progress_letter', '') ELSE h.progress_letter END,
    attendance_status = CASE WHEN v_fields ? 'attendance_status' THEN NULLIF(v_fields->>'attendance_status', '') ELSE h.attendance_status END,
    absence_reason = CASE WHEN v_fields ? 'absence_reason' THEN NULLIF(v_fields->>'absence_reason', '') ELSE h.absence_reason END,
    class_participation = CASE WHEN v_fields ? 'class_participation' THEN (v_fields->>'class_participation')::numeric ELSE h.class_participation END,
    classroom_behavior = CASE WHEN v_fields ? 'classroom_behavior' THEN (v_fields->>'classroom_behavior')::numeric ELSE h.classroom_behavior END,
    content = CASE WHEN v_fields ? 'content' THEN v_fields->>'content' ELSE h.content END,
    contact_notes = CASE WHEN v_fields ? 'contact_notes' THEN v_fields->>'contact_notes' ELSE h.contact_notes END,
    class_notes = CASE WHEN v_fields ? 'class_notes' THEN v_fields->>'class_notes' ELSE h.class_notes END,
    external_link = CASE WHEN v_fields ? 'external_link' THEN NULLIF(v_fields->>'external_link', '') ELSE h.external_link END,
    version = h.version + 1,
    updated_at = now()
  WHERE h.id = v_row.id
  RETURNING * INTO v_row;

  RETURN to_jsonb(v_row);
END $$;

REVOKE ALL ON FUNCTION public.update_enrollment_history_report(jsonb) FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.update_enrollment_history_report(jsonb) TO authenticated;

COMMIT;
