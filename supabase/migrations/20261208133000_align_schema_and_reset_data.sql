-- Align schema, indexes, and RLS policies across FitTracker tables
-- and reset all test data for clean first-run onboarding.

create table if not exists public.workouts (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  description text,
  split_type text not null,
  order_index integer default 1,
  is_active boolean default true,
  created_at timestamptz default now()
);

alter table public.workouts
  add column if not exists description text,
  add column if not exists order_index integer default 1,
  add column if not exists is_active boolean default true,
  add column if not exists created_at timestamptz default now();

create table if not exists public.exercises (
  id uuid primary key default gen_random_uuid(),
  workout_id uuid references public.workouts(id) on delete cascade,
  name text not null,
  muscle_group text not null,
  target_sets integer not null default 3,
  target_reps text not null default '8-12',
  rest_seconds integer not null default 90,
  notes text,
  order_index integer default 1,
  created_at timestamptz default now()
);

alter table public.exercises
  add column if not exists notes text,
  add column if not exists order_index integer default 1,
  add column if not exists created_at timestamptz default now();

create table if not exists public.workout_sessions (
  id uuid primary key default gen_random_uuid(),
  workout_id uuid references public.workouts(id) on delete set null,
  started_at timestamptz not null default now(),
  completed_at timestamptz,
  duration_minutes integer,
  feeling_rating integer,
  notes text
);

alter table public.workout_sessions
  add column if not exists completed_at timestamptz,
  add column if not exists duration_minutes integer,
  add column if not exists feeling_rating integer,
  add column if not exists notes text;

create table if not exists public.set_logs (
  id uuid primary key default gen_random_uuid(),
  session_id uuid references public.workout_sessions(id) on delete cascade,
  exercise_id uuid references public.exercises(id) on delete cascade,
  set_number integer not null,
  weight_kg numeric not null default 0,
  reps integer not null default 0,
  rpe numeric,
  is_warmup boolean default false,
  completed_at timestamptz default now()
);

alter table public.set_logs
  add column if not exists rpe numeric,
  add column if not exists is_warmup boolean default false,
  add column if not exists completed_at timestamptz default now();

create table if not exists public.user_preferences (
  id text primary key default 'default',
  language text not null default 'it' check (language in ('it', 'en')),
  equipped_gear_ids jsonb not null default '["wrist-wraps","lever-belt","synth-overdrive"]'::jsonb,
  custom_gear jsonb not null default '[]'::jsonb,
  onboarding_completed boolean not null default false,
  updated_at timestamptz not null default now()
);

alter table public.user_preferences
  add column if not exists onboarding_completed boolean not null default false,
  add column if not exists updated_at timestamptz not null default now();

create table if not exists public.workout_categories (
  id text primary key,
  label text not null,
  short_label text not null,
  color_hex text not null,
  is_custom boolean not null default true,
  created_at timestamptz not null default now()
);

-- Performance indexes aligned with Angular service queries
create index if not exists idx_workouts_is_active_order
  on public.workouts (is_active, order_index);

create index if not exists idx_exercises_workout_id_order
  on public.exercises (workout_id, order_index);

create index if not exists idx_workout_sessions_started_at
  on public.workout_sessions (started_at desc);

create index if not exists idx_workout_sessions_completed_at
  on public.workout_sessions (completed_at desc);

create index if not exists idx_set_logs_session_id
  on public.set_logs (session_id, set_number);

create index if not exists idx_set_logs_exercise_completed
  on public.set_logs (exercise_id, completed_at desc);

-- Enable RLS & grant explicit Data API privileges
alter table public.workouts enable row level security;
alter table public.exercises enable row level security;
alter table public.workout_sessions enable row level security;
alter table public.set_logs enable row level security;
alter table public.user_preferences enable row level security;
alter table public.workout_categories enable row level security;

grant select, insert, update, delete on public.workouts to anon, authenticated;
grant select, insert, update, delete on public.exercises to anon, authenticated;
grant select, insert, update, delete on public.workout_sessions to anon, authenticated;
grant select, insert, update, delete on public.set_logs to anon, authenticated;
grant select, insert, update on public.user_preferences to anon, authenticated;
grant select, insert, update, delete on public.workout_categories to anon, authenticated;

-- RLS policies for workouts
drop policy if exists "workouts_select" on public.workouts;
create policy "workouts_select" on public.workouts for select to anon, authenticated using (true);
drop policy if exists "workouts_insert" on public.workouts;
create policy "workouts_insert" on public.workouts for insert to anon, authenticated with check (true);
drop policy if exists "workouts_update" on public.workouts;
create policy "workouts_update" on public.workouts for update to anon, authenticated using (true) with check (true);
drop policy if exists "workouts_delete" on public.workouts;
create policy "workouts_delete" on public.workouts for delete to anon, authenticated using (true);

-- RLS policies for exercises
drop policy if exists "exercises_select" on public.exercises;
create policy "exercises_select" on public.exercises for select to anon, authenticated using (true);
drop policy if exists "exercises_insert" on public.exercises;
create policy "exercises_insert" on public.exercises for insert to anon, authenticated with check (true);
drop policy if exists "exercises_update" on public.exercises;
create policy "exercises_update" on public.exercises for update to anon, authenticated using (true) with check (true);
drop policy if exists "exercises_delete" on public.exercises;
create policy "exercises_delete" on public.exercises for delete to anon, authenticated using (true);

-- RLS policies for workout_sessions
drop policy if exists "workout_sessions_select" on public.workout_sessions;
create policy "workout_sessions_select" on public.workout_sessions for select to anon, authenticated using (true);
drop policy if exists "workout_sessions_insert" on public.workout_sessions;
create policy "workout_sessions_insert" on public.workout_sessions for insert to anon, authenticated with check (true);
drop policy if exists "workout_sessions_update" on public.workout_sessions;
create policy "workout_sessions_update" on public.workout_sessions for update to anon, authenticated using (true) with check (true);
drop policy if exists "workout_sessions_delete" on public.workout_sessions;
create policy "workout_sessions_delete" on public.workout_sessions for delete to anon, authenticated using (true);

-- RLS policies for set_logs
drop policy if exists "set_logs_select" on public.set_logs;
create policy "set_logs_select" on public.set_logs for select to anon, authenticated using (true);
drop policy if exists "set_logs_insert" on public.set_logs;
create policy "set_logs_insert" on public.set_logs for insert to anon, authenticated with check (true);
drop policy if exists "set_logs_update" on public.set_logs;
create policy "set_logs_update" on public.set_logs for update to anon, authenticated using (true) with check (true);
drop policy if exists "set_logs_delete" on public.set_logs;
create policy "set_logs_delete" on public.set_logs for delete to anon, authenticated using (true);

-- RLS policies for user_preferences
drop policy if exists "user_preferences_select" on public.user_preferences;
create policy "user_preferences_select" on public.user_preferences for select to anon, authenticated using (true);
drop policy if exists "user_preferences_insert" on public.user_preferences;
create policy "user_preferences_insert" on public.user_preferences for insert to anon, authenticated with check (true);
drop policy if exists "user_preferences_update" on public.user_preferences;
create policy "user_preferences_update" on public.user_preferences for update to anon, authenticated using (true) with check (true);

-- RLS policies for workout_categories
drop policy if exists "workout_categories_select" on public.workout_categories;
create policy "workout_categories_select" on public.workout_categories for select to anon, authenticated using (true);
drop policy if exists "workout_categories_insert" on public.workout_categories;
create policy "workout_categories_insert" on public.workout_categories for insert to anon, authenticated with check (true);
drop policy if exists "workout_categories_update" on public.workout_categories;
create policy "workout_categories_update" on public.workout_categories for update to anon, authenticated using (true) with check (true);
drop policy if exists "workout_categories_delete" on public.workout_categories;
create policy "workout_categories_delete" on public.workout_categories for delete to anon, authenticated using (is_custom = true);

-- Cleanly reset all test data so the app starts empty for onboarding
truncate table
  public.set_logs,
  public.workout_sessions,
  public.exercises,
  public.workouts,
  public.workout_categories,
  public.user_preferences
restart identity cascade;
