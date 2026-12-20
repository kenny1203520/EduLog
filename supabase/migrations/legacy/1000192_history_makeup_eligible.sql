-- Bridge for v2.0.0-alpha.12 databases (formerly 2000007, now part of the baseline); safe to rerun.
-- A student from another class who joins a lesson as a makeup has a report-backed place on that
-- lesson's roster (create_makeup_report), but history routing and binding accepted only the
-- enrollment's own class or a single-lesson transfer, so the source report of that makeup lesson
-- stayed as unbound enrollment history. The report the makeup created now makes the lesson
-- eligible, so the history binds into it.
CREATE OR REPLACE FUNCTION public.history_occurrence_eligible(p_enrollment uuid, p_occurrence uuid) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public'
    AS $$
 SELECT EXISTS(SELECT 1 FROM public.get_effective_occurrence_enrollment_ids(p_occurrence) e WHERE e.enrollment_id=p_enrollment)
 AND NOT EXISTS(SELECT 1 FROM public.single_lesson_transfers t WHERE t.enrollment_id=p_enrollment AND t.source_occurrence_id=p_occurrence AND t.cancelled_at IS NULL)
 AND EXISTS(SELECT 1 FROM public.class_occurrences o JOIN public.enrollments e ON e.id=p_enrollment WHERE o.id=p_occurrence AND o.status<>'cancelled'
   AND (o.class_session_id=e.class_session_id
     OR EXISTS(SELECT 1 FROM public.single_lesson_transfers t JOIN public.class_occurrences source ON source.id=t.source_occurrence_id WHERE t.enrollment_id=e.id AND t.target_occurrence_id=o.id AND t.cancelled_at IS NULL AND source.status<>'cancelled')
     OR EXISTS(SELECT 1 FROM public.occurrence_reports r WHERE r.enrollment_id=e.id AND r.class_occurrence_id=o.id)));
$$;
