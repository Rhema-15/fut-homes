-- Web push subscriptions for room alerts: a seeker who allows phone
-- notifications gets a buzz when a matching room is listed (email too).
-- Run once in Supabase → SQL Editor → New query → paste → Run.
-- Safe to run more than once. Code no-ops until this is run.

create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  email text not null
    check (email = lower(email) and email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  endpoint text not null unique check (char_length(endpoint) <= 1000),
  p256dh text not null check (char_length(p256dh) <= 300),
  auth text not null check (char_length(auth) <= 300),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists push_subscriptions_email_idx
  on public.push_subscriptions (email);

alter table public.push_subscriptions enable row level security;

-- No anon access at all: subscriptions are saved by a server action
-- with the secret key, and sent to by the server. Admins can inspect.
drop policy if exists "Admin manages push subscriptions" on public.push_subscriptions;
create policy "Admin manages push subscriptions"
  on public.push_subscriptions for all to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

grant select, insert, update, delete on public.push_subscriptions to authenticated;

notify pgrst, 'reload schema';

select 'ok' as push_setup;
