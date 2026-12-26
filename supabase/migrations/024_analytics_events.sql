-- Analytics events: room views, WhatsApp clicks and page views.
-- Privacy-friendly: no names, phone numbers, IP addresses or device IDs.
-- Only the event type, room (if any), page path and referring website name.
-- Safe to run more than once.
-- Supabase → SQL Editor → New query → paste → Run.

create table if not exists public.analytics_events (
  id bigint generated always as identity primary key,
  event_type text not null check (event_type in ('page_view', 'room_view', 'whatsapp_click')),
  listing_id uuid references public.listings (id) on delete set null,
  path text,
  referrer_host text,
  created_at timestamptz not null default now()
);

create index if not exists analytics_events_created_idx
  on public.analytics_events (created_at desc);
create index if not exists analytics_events_type_created_idx
  on public.analytics_events (event_type, created_at desc);
create index if not exists analytics_events_listing_idx
  on public.analytics_events (listing_id, created_at desc);

alter table public.analytics_events enable row level security;

-- Only the owner can read analytics (it sits beside payment conversion).
-- The website server writes events with the secret key; the public
-- cannot read or write this table directly.
drop policy if exists "Owner reads analytics" on public.analytics_events;
create policy "Owner reads analytics"
  on public.analytics_events for select to authenticated
  using ((select public.is_owner()));
