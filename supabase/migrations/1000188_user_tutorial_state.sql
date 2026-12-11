-- ==========================================
-- User tutorial progress
-- ==========================================
-- Stores which guided-tutorial lessons a user finished and whether the
-- welcome card was dismissed, so the tutorial follows a login across devices.
-- The existing owner-only RLS policies on user_preferences cover the column.
-- Dependencies: 1000007_user_preferences.sql
-- ==========================================

ALTER TABLE public.user_preferences
    ADD COLUMN IF NOT EXISTS tutorial_state jsonb NOT NULL DEFAULT '{}'::jsonb;

ALTER TABLE public.user_preferences
    DROP CONSTRAINT IF EXISTS user_preferences_tutorial_state_check,
    ADD CONSTRAINT user_preferences_tutorial_state_check CHECK (
        jsonb_typeof(tutorial_state) = 'object'
        AND octet_length(tutorial_state::text) <= 16384
    );

COMMENT ON COLUMN public.user_preferences.tutorial_state IS
'Guided tutorial progress: {"v":1,"welcomeDismissedAt"?:iso,"lessons":{"<lessonId>":{"completedAt"?:iso,"lastStep"?:int}}}.';
