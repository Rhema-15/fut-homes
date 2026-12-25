-- IT rooms: 400L students going for industrial training rent out their
-- rooms for ~6 months. They apply once, with everything, on /it-rooms.
-- Run once in Supabase → SQL Editor → New query → paste → Run.
-- Safe to run more than once.

create table if not exists public.it_applications (
  id uuid primary key default gen_random_uuid(),
  full_name text not null check (char_length(trim(full_name)) between 2 and 120),
  whatsapp text not null check (whatsapp ~ '^234[789][0-9]{9}$'),
  level_department text check (level_department is null or char_length(level_department) <= 120),
  room_type text not null
    check (room_type in ('single_room', 'self_contain', 'room_parlour', 'flat', 'shared')),
  location text not null
    check (location in ('gk', 'dama', 'gidan_painti', 'bosso', 'gidan_mangoro')),
  area text not null check (char_length(trim(area)) between 2 and 120),
  lodge_name text check (lodge_name is null or char_length(lodge_name) <= 120),
  price_6_months integer not null check (price_6_months > 0 and price_6_months <= 5000000),
  available_from date not null,
  available_till date not null check (available_till > available_from),
  amenities text[] not null default '{}',
  caretaker_permission text not null check (caretaker_permission in ('yes', 'not_yet')),
  belongings text not null check (belongings in ('moved_out', 'locked_corner')),
  notes text check (notes is null or char_length(notes) <= 1000),
  photo_paths text[] not null default '{}'
    check (array_length(photo_paths, 1) is null or array_length(photo_paths, 1) <= 8),
  video_path text,
  video_seconds integer check (video_seconds is null or video_seconds >= 0),
  status text not null default 'new'
    check (status in ('new', 'approved', 'rejected', 'listed')),
  listing_id uuid references public.listings (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists it_applications_created_at_idx
  on public.it_applications (created_at desc);
create index if not exists it_applications_status_idx
  on public.it_applications (status);

alter table public.it_applications enable row level security;

-- Students apply without an account: insert only, and only as a fresh
-- "new" application. They can never read, change or delete applications
-- (their names and phone numbers stay private).
drop policy if exists "Anyone can apply for IT rooms" on public.it_applications;
create policy "Anyone can apply for IT rooms"
  on public.it_applications for insert to anon, authenticated
  with check (status = 'new' and listing_id is null);

-- Owner and sub admins review applications.
drop policy if exists "Admin manages IT applications" on public.it_applications;
create policy "Admin manages IT applications"
  on public.it_applications for all to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

grant insert on public.it_applications to anon;
grant select, insert, update, delete on public.it_applications to authenticated;

notify pgrst, 'reload schema';

select 'ok' as it_applications_setup;
