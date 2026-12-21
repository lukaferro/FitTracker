-- Block 1 migration: exercise variants, per-exercise session notes, and real execution order.
-- Follows authenticated-only RLS posture from 20261210130000_lockdown_rls_authenticated_only.sql.

alter table public.exercises
  add column if not exists variants text[] not null default '{}';

alter table public.set_logs
  add column if not exists variant_name text,
  add column if not exists execution_order integer;

create table if not exists public.session_exercise_logs (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.workout_sessions(id) on delete cascade,
  exercise_id uuid not null references public.exercises(id) on delete cascade,
  execution_order integer not null default 1,
  notes text,
  selected_variant text,
  updated_at timestamptz not null default now(),
  unique (session_id, exercise_id)
);

-- Performance & foreign-key indexes
create index if not exists idx_set_logs_exercise_variant_completed
  on public.set_logs (exercise_id, variant_name, completed_at desc);

create index if not exists idx_session_exercise_logs_exercise_updated
  on public.session_exercise_logs (exercise_id, updated_at desc);

-- Enable RLS and restrict strictly to authenticated users (zero anon access)
alter table public.session_exercise_logs enable row level security;

revoke all on table public.session_exercise_logs from anon;
grant select, insert, update, delete on public.session_exercise_logs to authenticated;

drop policy if exists "session_exercise_logs_select" on public.session_exercise_logs;
create policy "session_exercise_logs_select" on public.session_exercise_logs
  for select to authenticated using (true);

drop policy if exists "session_exercise_logs_insert" on public.session_exercise_logs;
create policy "session_exercise_logs_insert" on public.session_exercise_logs
  for insert to authenticated with check (true);

drop policy if exists "session_exercise_logs_update" on public.session_exercise_logs;
create policy "session_exercise_logs_update" on public.session_exercise_logs
  for update to authenticated using (true) with check (true);

drop policy if exists "session_exercise_logs_delete" on public.session_exercise_logs;
create policy "session_exercise_logs_delete" on public.session_exercise_logs
  for delete to authenticated using (true);
