-- Contacts list: emails/WhatsApps quietly collected from real
-- interactions (payments, IT applications) for promotions.
-- No student signups. Run once in Supabase → SQL Editor → paste → Run.
-- Safe to run more than once. The site works before this is run:
-- contact collection is a no-op until the table exists.

create table if not exists public.contacts (
  id uuid primary key default gen_random_uuid(),
  name text check (name is null or char_length(name) <= 120),
  email text not null unique
    check (email = lower(email) and email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  whatsapp text check (whatsapp is null or whatsapp ~ '^234[789][0-9]{9}$'),
  tags text[] not null default '{}',
  source text check (source is null or char_length(source) <= 80),
  unsubscribed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists contacts_tags_idx on public.contacts using gin (tags);
create index if not exists contacts_created_at_idx on public.contacts (created_at desc);

alter table public.contacts enable row level security;

-- Admins only. No anon access at all: students never read or write
-- this table directly; the server collects contacts with the secret
-- key, and unsubscribe links are HMAC-signed.
drop policy if exists "Admin manages contacts" on public.contacts;
create policy "Admin manages contacts"
  on public.contacts for all to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

grant select, insert, update, delete on public.contacts to authenticated;

notify pgrst, 'reload schema';

select 'ok' as contacts_setup;
