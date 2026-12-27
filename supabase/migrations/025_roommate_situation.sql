-- Roommate matching: has-room vs needs-room clarity.
-- Students now say first whether they HAVE a room (and need a
-- roommate) or NEED a room and a roommate, like SpareRoom's
-- "rooms for rent" vs "room wanted". Has-room students also give
-- their lodge name and may add a room video (optional).
-- Existing applications keep situation = null; admin shows
-- "Not stated — ask" for them instead of guessing.
-- Run once in Supabase → SQL Editor → New query → paste → Run.
-- Safe to run more than once. The site keeps working before this
-- runs: new applications save with the situation written into
-- their note until these columns exist.

alter table public.roommate_applications
  add column if not exists situation text
    check (situation is null or situation in ('has_room', 'needs_room')),
  add column if not exists lodge_name text
    check (lodge_name is null or char_length(trim(lodge_name)) between 2 and 120),
  add column if not exists video_path text
    check (video_path is null or video_path ~ '^listings/[\w-]+\.(mp4|webm|mov)$');

create index if not exists roommate_applications_situation_idx
  on public.roommate_applications (situation);

notify pgrst, 'reload schema';

select 'ok' as roommate_situation_setup;
