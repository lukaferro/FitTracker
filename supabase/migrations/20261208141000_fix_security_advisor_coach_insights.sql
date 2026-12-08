-- Resolve Supabase Security Advisor critical finding:
-- public.coach_insights is an unused legacy table without RLS enabled.
DROP TABLE IF EXISTS public.coach_insights CASCADE;

-- Safety check: ensure RLS remains enabled on all active public tables.
ALTER TABLE IF EXISTS public.workouts ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.exercises ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.workout_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.set_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.user_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.workout_categories ENABLE ROW LEVEL SECURITY;
