-- Track exact pure rest seconds (target + extra overtime before starting the next set) for Issue #1.
alter table public.set_logs
  add column if not exists actual_rest_seconds integer;
