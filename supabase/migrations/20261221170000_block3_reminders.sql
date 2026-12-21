-- Block 3 migration: workout & streak reminder preferences (#9).
-- public.user_preferences already has authenticated-only RLS enabled.

alter table public.user_preferences
  add column if not exists reminder_preferences jsonb not null default '{}'::jsonb;
