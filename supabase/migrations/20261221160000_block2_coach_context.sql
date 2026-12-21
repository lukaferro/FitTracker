-- Block 2 migration: AI Coach gym/crowd profile and learned weekday habits (#14).
-- public.user_preferences already has authenticated-only RLS enabled.

alter table public.user_preferences
  add column if not exists coach_context jsonb not null default '{}'::jsonb;
