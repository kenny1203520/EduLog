-- Seed data for backup_restore_upgrade.sh: one teacher's classroom, course,
-- schedule, student, enrollment, attendance and report, written against the
-- v2.0.0-alpha.12 schema.
\set ON_ERROR_STOP on

BEGIN;

INSERT INTO auth.users(id, email) VALUES
  ('b1100000-0000-4000-8000-000000000001', 'backup-owner@example.test');
UPDATE public.profiles SET account_status = 'active'
WHERE auth_user_id = 'b1100000-0000-4000-8000-000000000001';

INSERT INTO public.user_role_assignments(user_id, role_id, scope_type, scope_id, effective_from, effective_to, status)
SELECT 'b1100000-0000-4000-8000-000000000001', id, 'system', NULL, DATE '2020-01-01', NULL, 'active'
FROM public.roles WHERE code = 'teaching_owner' AND domain = 'teaching';

INSERT INTO public.classrooms(id, name, user_id, teaching_id)
VALUES ('b1300000-0000-4000-8000-000000000001', 'Backup Classroom', 'b1100000-0000-4000-8000-000000000001', 'b1200000-0000-4000-8000-000000000001');
INSERT INTO public.courses(id, subject, stage, user_id, teaching_id)
VALUES ('b1400000-0000-4000-8000-000000000001', 'Backup Course', 'primary', 'b1100000-0000-4000-8000-000000000001', 'b1200000-0000-4000-8000-000000000001');
INSERT INTO public.lessons(id, course_id, title, sequence, user_id) VALUES
  ('b1500000-0000-4000-8000-000000000001', 'b1400000-0000-4000-8000-000000000001', 'Backup Lesson One', 1, 'b1100000-0000-4000-8000-000000000001'),
  ('b1500000-0000-4000-8000-000000000002', 'b1400000-0000-4000-8000-000000000001', 'Backup Lesson Two', 2, 'b1100000-0000-4000-8000-000000000001');
INSERT INTO public.class_sessions(id, name, classroom_id, course_ids, start_time, end_time, user_id, start_date, end_date, teaching_id)
VALUES ('b1600000-0000-4000-8000-000000000001', 'Backup Session', 'b1300000-0000-4000-8000-000000000001',
        ARRAY['b1400000-0000-4000-8000-000000000001']::uuid[], '09:00', '10:00', 'b1100000-0000-4000-8000-000000000001',
        DATE '2026-01-01', DATE '2026-12-31', 'b1200000-0000-4000-8000-000000000001');

INSERT INTO public.students(id, name, user_id)
VALUES ('b1700000-0000-4000-8000-000000000001', 'Backup Student', 'b1100000-0000-4000-8000-000000000001');
INSERT INTO public.enrollments(id, student_id, course_id, classroom_id, class_session_id, status, user_id, start_date, lesson_number)
VALUES ('b1800000-0000-4000-8000-000000000001', 'b1700000-0000-4000-8000-000000000001', 'b1400000-0000-4000-8000-000000000001',
        'b1300000-0000-4000-8000-000000000001', 'b1600000-0000-4000-8000-000000000001', 'regular',
        'b1100000-0000-4000-8000-000000000001', DATE '2026-01-01', 1);
INSERT INTO public.class_occurrences(id, class_session_id, occurrence_date, status, is_conducted) VALUES
  ('b1a00000-0000-4000-8000-000000000001', 'b1600000-0000-4000-8000-000000000001', DATE '2026-04-06', 'completed', true),
  ('b1a00000-0000-4000-8000-000000000002', 'b1600000-0000-4000-8000-000000000001', DATE '2026-04-13', 'completed', true);
INSERT INTO public.occurrence_reports(id, enrollment_id, class_occurrence_id, lesson_id, content, version, is_completed, attendance_status) VALUES
  ('b1b00000-0000-4000-8000-000000000001', 'b1800000-0000-4000-8000-000000000001', 'b1a00000-0000-4000-8000-000000000001',
   'b1500000-0000-4000-8000-000000000001', 'Read chapter one aloud.', 1, true, 'present'),
  ('b1b00000-0000-4000-8000-000000000002', 'b1800000-0000-4000-8000-000000000001', 'b1a00000-0000-4000-8000-000000000002',
   'b1500000-0000-4000-8000-000000000002', 'Absent; make-up next week.', 1, false, 'absent');

COMMIT;
