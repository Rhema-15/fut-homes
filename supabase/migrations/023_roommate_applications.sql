-- Roommate matching: students who cannot afford a room alone apply on
-- /roommates. FUT Homes matches them by hand and introduces matches on
-- WhatsApp. (021 was room alerts and 022 was push, so this is 023.)
-- Run once in Supabase → SQL Editor → New query → paste → Run.
-- Safe to run more than once.

create table if not exists public.roommate_applications (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  name text not null check (char_length(trim(name)) between 2 and 120),
  whatsapp text not null check (whatsapp ~ '^234[789][0-9]{9}$'),
  email text check (email is null or (char_length(email) <= 160 and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$')),
  gender text not null check (gender in ('male', 'female')),
  level text check (level is null or level in ('100L', '200L', '300L', '400L', '500L')),
  budget integer not null check (budget > 0 and budget <= 5000000),
  location text not null
    check (location in ('gk', 'dama', 'gidan_painti', 'bosso', 'gidan_mangoro', 'anywhere')),
  room_type_pref text not null default 'any'
    check (room_type_pref in ('shared', 'self_contain', 'flat', 'any')),
  sleep text not null check (sleep in ('early', 'late', 'flexible')),
  study text not null check (study in ('quiet', 'music_ok', 'flexible')),
  cleanliness text not null check (cleanliness in ('very_tidy', 'normal', 'relaxed')),
  social text not null check (social in ('quiet_home', 'visitors_ok')),
  notes text check (notes is null or char_length(notes) <= 1000),
  status text not null default 'new' check (status in ('new', 'matched', 'closed')),
  matched_with uuid references public.roommate_applications (id) on delete set null,
  admin_note text check (admin_note is null or char_length(admin_note) <= 1000)
);

create index if not exists roommate_applications_created_at_idx
  on public.roommate_applications (created_at desc);
create index if not exists roommate_applications_status_idx
  on public.roommate_applications (status);

alter table public.roommate_applications enable row level security;

-- Students apply without an account: insert only, and only as a fresh
-- "new" application with no match attached. They can never read,
-- change or delete applications (names and phone numbers stay private;
-- the public page's "students looking" count is read server-side with
-- the secret key and only the number is shown).
drop policy if exists "Anyone can apply for a roommate" on public.roommate_applications;
create policy "Anyone can apply for a roommate"
  on public.roommate_applications for insert to anon, authenticated
  with check (status = 'new' and matched_with is null and admin_note is null);

-- Owner and sub admins review and match applications.
drop policy if exists "Admin manages roommate applications" on public.roommate_applications;
create policy "Admin manages roommate applications"
  on public.roommate_applications for all to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

grant insert on public.roommate_applications to anon;
grant select, insert, update, delete on public.roommate_applications to authenticated;

notify pgrst, 'reload schema';

select 'ok' as roommate_applications_setup;
