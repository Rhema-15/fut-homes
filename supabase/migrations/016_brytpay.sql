-- Payments switch from Paystack to BRYT Pay (bank transfer to a
-- single-use virtual account). Adds the transfer details to payments.
-- The website works before this is run (details are kept inside
-- room_snapshot.transfer), but run it so admin/reporting can use the
-- columns directly.
-- Safe to run more than once.
-- Supabase → SQL Editor → New query → paste → Run.

alter table public.payments add column if not exists provider text default 'brytpay';
-- BRYT Pay's reference for the payment (ours is payments.reference,
-- sent as partner_reference).
alter table public.payments add column if not exists provider_reference text;
alter table public.payments add column if not exists bank_name text;
alter table public.payments add column if not exists account_number text;
alter table public.payments add column if not exists account_name text;
-- Naira. amount_to_pay is what the student was told to transfer;
-- fee_amount/net_amount are BRYT Pay's cut and what FUT Homes settles
-- (FUT Homes absorbs the 1.5% fee); amount_received is what arrived.
alter table public.payments add column if not exists amount_to_pay integer;
alter table public.payments add column if not exists fee_amount integer;
alter table public.payments add column if not exists net_amount integer;
alter table public.payments add column if not exists amount_received integer;
-- When the single-use account stops accepting transfers.
alter table public.payments add column if not exists expires_at timestamptz;

create index if not exists payments_provider_reference on public.payments (provider_reference);
create index if not exists payments_listing_status on public.payments (listing_id, status);

-- Gives a paid payment its receipt number exactly once, atomically:
-- concurrent finalize calls (webhook + polling) can't burn numbers or
-- leave gaps. Returns the payment's receipt number.
create or replace function public.assign_receipt_no(p_payment_id uuid)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_no bigint;
begin
  select receipt_no into v_no
    from public.payments
    where id = p_payment_id and status = 'paid'
    for update;
  if not found then
    return null;
  end if;
  if v_no is not null then
    return v_no;
  end if;
  v_no := nextval('public.receipt_no_seq');
  update public.payments set receipt_no = v_no where id = p_payment_id;
  return v_no;
end;
$$;
revoke execute on function public.assign_receipt_no(uuid) from public, anon, authenticated;
grant execute on function public.assign_receipt_no(uuid) to service_role;

notify pgrst, 'reload schema';

select 'ok' as brytpay_setup;
