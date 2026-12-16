-- Payments: students pay FUT Homes through Paystack (inspection fee, or the
-- full move-in total), and get a receipt.
-- Safe to run more than once.
-- Supabase → SQL Editor → New query → paste → Run.

-- Inspection fee per room (empty = no "Pay inspection fee" button).
alter table public.listings add column if not exists inspection_fee integer
  check (inspection_fee is null or inspection_fee >= 0);

-- Receipt numbers: FH-000001, FH-000002, ...
create sequence if not exists public.receipt_no_seq;

create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  -- Our reference, also sent to Paystack. Long and random: it is also the
  -- key to the student's receipt page.
  reference text not null unique,
  listing_id uuid references public.listings (id) on delete set null,
  agent_id uuid references public.agents (id) on delete set null,
  kind text not null check (kind in ('inspection', 'move_in')),
  -- Naira. items = [{ label, amount }] as shown on the receipt.
  amount integer not null check (amount > 0),
  items jsonb not null default '[]',
  -- What the room was when paid for (the listing may change later).
  room_snapshot jsonb not null default '{}',
  student_name text not null,
  student_email text not null,
  student_phone text not null,
  status text not null default 'pending' check (status in ('pending', 'paid', 'failed')),
  receipt_no bigint unique,
  channel text,
  paid_at timestamptz,
  emailed_at timestamptz,
  -- Admin: when the agent was paid their share.
  agent_paid_at timestamptz,
  admin_note text,
  created_at timestamptz not null default now()
);

create index if not exists payments_status_created on public.payments (status, created_at desc);
create index if not exists payments_listing on public.payments (listing_id);

alter table public.payments enable row level security;

-- Only the admin can see or change payments in the dashboard. The public
-- can't read or write this table at all: the website server writes it
-- with the secret key after checking with Paystack.
drop policy if exists "Admin manages payments" on public.payments;
create policy "Admin manages payments"
  on public.payments for all to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

-- Gives a paid payment its receipt number (once).
create or replace function public.next_receipt_no()
returns bigint
language sql
security definer
set search_path = ''
as $$ select nextval('public.receipt_no_seq'); $$;
revoke execute on function public.next_receipt_no() from public, anon, authenticated;
grant execute on function public.next_receipt_no() to service_role;

notify pgrst, 'reload schema';

select 'ok' as payments_setup;
