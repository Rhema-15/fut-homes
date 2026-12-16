-- Shared rooms: how many roommates are still needed. Each paid move-in
-- counts it down; at 0 the room is marked taken. Empty = not counted.
-- Safe to run more than once.
-- Supabase → SQL Editor → New query → paste → Run.

alter table public.listings add column if not exists spaces_left integer
  check (spaces_left is null or spaces_left >= 0);

notify pgrst, 'reload schema';

select 'ok' as roommates_needed_setup;
