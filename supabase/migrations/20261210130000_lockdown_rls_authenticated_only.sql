-- Lock down FitTracker tables for single-user authenticated access only.
-- Revoke all anon privileges, drop any policy including anon/public, and
-- recreate existing operations exclusively for the authenticated role.

revoke all on all tables in schema public from anon;
revoke all on all sequences in schema public from anon;

revoke all on table public.workouts from anon;
revoke all on table public.exercises from anon;
revoke all on table public.workout_sessions from anon;
revoke all on table public.set_logs from anon;
revoke all on table public.user_preferences from anon;
revoke all on table public.workout_categories from anon;

do $$
declare
  r record;
begin
  for r in
    select schemaname, tablename, policyname
    from pg_policies
    where schemaname = 'public'
      and ('anon' = any(roles) or 'public' = any(roles))
  loop
    execute format('drop policy if exists %I on %I.%I', r.policyname, r.schemaname, r.tablename);
  end loop;
end
$$;

alter table if exists public.workouts enable row level security;
alter table if exists public.exercises enable row level security;
alter table if exists public.workout_sessions enable row level security;
alter table if exists public.set_logs enable row level security;
alter table if exists public.user_preferences enable row level security;
alter table if exists public.workout_categories enable row level security;

grant select, insert, update, delete on public.workouts to authenticated;
grant select, insert, update, delete on public.exercises to authenticated;
grant select, insert, update, delete on public.workout_sessions to authenticated;
grant select, insert, update, delete on public.set_logs to authenticated;
grant select, insert, update on public.user_preferences to authenticated;
grant select, insert, update, delete on public.workout_categories to authenticated;

-- RLS policies for workouts (authenticated only)
drop policy if exists "workouts_select" on public.workouts;
create policy "workouts_select" on public.workouts for select to authenticated using (true);
drop policy if exists "workouts_insert" on public.workouts;
create policy "workouts_insert" on public.workouts for insert to authenticated with check (true);
drop policy if exists "workouts_update" on public.workouts;
create policy "workouts_update" on public.workouts for update to authenticated using (true) with check (true);
drop policy if exists "workouts_delete" on public.workouts;
create policy "workouts_delete" on public.workouts for delete to authenticated using (true);

-- RLS policies for exercises (authenticated only)
drop policy if exists "exercises_select" on public.exercises;
create policy "exercises_select" on public.exercises for select to authenticated using (true);
drop policy if exists "exercises_insert" on public.exercises;
create policy "exercises_insert" on public.exercises for insert to authenticated with check (true);
drop policy if exists "exercises_update" on public.exercises;
create policy "exercises_update" on public.exercises for update to authenticated using (true) with check (true);
drop policy if exists "exercises_delete" on public.exercises;
create policy "exercises_delete" on public.exercises for delete to authenticated using (true);

-- RLS policies for workout_sessions (authenticated only)
drop policy if exists "workout_sessions_select" on public.workout_sessions;
create policy "workout_sessions_select" on public.workout_sessions for select to authenticated using (true);
drop policy if exists "workout_sessions_insert" on public.workout_sessions;
create policy "workout_sessions_insert" on public.workout_sessions for insert to authenticated with check (true);
drop policy if exists "workout_sessions_update" on public.workout_sessions;
create policy "workout_sessions_update" on public.workout_sessions for update to authenticated using (true) with check (true);
drop policy if exists "workout_sessions_delete" on public.workout_sessions;
create policy "workout_sessions_delete" on public.workout_sessions for delete to authenticated using (true);

-- RLS policies for set_logs (authenticated only)
drop policy if exists "set_logs_select" on public.set_logs;
create policy "set_logs_select" on public.set_logs for select to authenticated using (true);
drop policy if exists "set_logs_insert" on public.set_logs;
create policy "set_logs_insert" on public.set_logs for insert to authenticated with check (true);
drop policy if exists "set_logs_update" on public.set_logs;
create policy "set_logs_update" on public.set_logs for update to authenticated using (true) with check (true);
drop policy if exists "set_logs_delete" on public.set_logs;
create policy "set_logs_delete" on public.set_logs for delete to authenticated using (true);

-- RLS policies for user_preferences (authenticated only; no delete)
drop policy if exists "user_preferences_select" on public.user_preferences;
create policy "user_preferences_select" on public.user_preferences for select to authenticated using (true);
drop policy if exists "user_preferences_insert" on public.user_preferences;
create policy "user_preferences_insert" on public.user_preferences for insert to authenticated with check (true);
drop policy if exists "user_preferences_update" on public.user_preferences;
create policy "user_preferences_update" on public.user_preferences for update to authenticated using (true) with check (true);

-- RLS policies for workout_categories (authenticated only)
drop policy if exists "workout_categories_select" on public.workout_categories;
create policy "workout_categories_select" on public.workout_categories for select to authenticated using (true);
drop policy if exists "workout_categories_insert" on public.workout_categories;
create policy "workout_categories_insert" on public.workout_categories for insert to authenticated with check (true);
drop policy if exists "workout_categories_update" on public.workout_categories;
create policy "workout_categories_update" on public.workout_categories for update to authenticated using (true) with check (true);
drop policy if exists "workout_categories_delete" on public.workout_categories;
create policy "workout_categories_delete" on public.workout_categories for delete to authenticated using (is_custom = true);
