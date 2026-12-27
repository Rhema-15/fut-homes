-- Public roommate cards (CEO approved 2026-12-27): approved has-room
-- students show as area-only cards on /roommates even without video.
-- Owner permission (listing_permission, 026) is required; admin
-- approves/hides; cards expire after 14 days unless refreshed.
-- Interest is recorded here and emailed to FUT Homes.
-- Safe to run more than once. Site works before this runs: approval
-- rides in a private admin_note token and interest still emails.
alter table public.roommate_applications
  add column if not exists public_card_status text
    check (public_card_status is null or public_card_status in ('pending','approved','hidden')),
  add column if not exists public_card_expires_at timestamptz,
  add column if not exists public_card_refreshed_at timestamptz;

create table if not exists public.roommate_card_interests (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  application_id uuid not null references public.roommate_applications(id) on delete cascade,
  name text not null check (char_length(trim(name)) between 2 and 120),
  whatsapp text not null check (whatsapp ~ '^234[789][0-9]{9}$'),
  status text not null default 'new' check (status in ('new','contacted','closed'))
);
create index if not exists roommate_card_interests_app_idx
  on public.roommate_card_interests(application_id, created_at desc);
alter table public.roommate_card_interests enable row level security;
drop policy if exists "Admin manages roommate card interests" on public.roommate_card_interests;
create policy "Admin manages roommate card interests"
  on public.roommate_card_interests for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
grant select, insert, update, delete on public.roommate_card_interests to authenticated;
notify pgrst, 'reload schema';
select 'ok' as roommate_public_cards_setup;
