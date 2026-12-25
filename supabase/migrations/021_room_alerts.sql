-- Room alerts: lodge seekers tell FUT Homes what they want (area,
-- room type, budget); when a matching room is listed they get an
-- email. No student signups. Run once in Supabase → SQL Editor →
-- New query → paste → Run. Safe to run more than once.
-- The site works before this is run: the form shows a friendly
-- WhatsApp fallback and publish-time matching is a no-op.

create table if not exists public.room_alerts (
  id uuid primary key default gen_random_uuid(),
  name text check (name is null or char_length(name) <= 120),
  email text not null
    check (email = lower(email) and email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  whatsapp text check (whatsapp is null or whatsapp ~ '^234[789][0-9]{9}$'),
  -- null = any location / any room type / any budget
  location text check (location is null or location in ('gk', 'dama', 'gidan_painti', 'bosso', 'gidan_mangoro')),
  room_type text check (room_type is null or room_type in ('single_room', 'self_contain', 'room_parlour', 'flat', 'shared')),
  max_budget integer check (max_budget is null or (max_budget > 0 and max_budget <= 10000000)),
  active boolean not null default true,
  last_notified_listing_id uuid references public.listings (id) on delete set null,
  last_notified_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists room_alerts_active_idx
  on public.room_alerts (active, location, room_type);
create index if not exists room_alerts_email_idx
  on public.room_alerts (email);
create index if not exists room_alerts_created_at_idx
  on public.room_alerts (created_at desc);

-- One row per alert+listing email actually sent, so re-publishing or
-- re-saving a room never emails the same seeker twice about it.
create table if not exists public.room_alert_sends (
  alert_id uuid not null references public.room_alerts (id) on delete cascade,
  listing_id uuid not null references public.listings (id) on delete cascade,
  sent_at timestamptz not null default now(),
  primary key (alert_id, listing_id)
);

alter table public.room_alerts enable row level security;
alter table public.room_alert_sends enable row level security;

-- Students set an alert without an account: insert only, and only as
-- a fresh active alert. They can never read other seekers' details.
drop policy if exists "Anyone can set a room alert" on public.room_alerts;
create policy "Anyone can set a room alert"
  on public.room_alerts for insert to anon, authenticated
  with check (active = true and last_notified_listing_id is null);

-- Owner and sub admins manage alerts and see the send log.
drop policy if exists "Admin manages room alerts" on public.room_alerts;
create policy "Admin manages room alerts"
  on public.room_alerts for all to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

drop policy if exists "Admin manages room alert sends" on public.room_alert_sends;
create policy "Admin manages room alert sends"
  on public.room_alert_sends for all to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

grant insert on public.room_alerts to anon;
grant select, insert, update, delete on public.room_alerts to authenticated;
grant select, insert, update, delete on public.room_alert_sends to authenticated;

notify pgrst, 'reload schema';

select 'ok' as room_alerts_setup;
