-- Admin roles: owner (Rhema, everything incl. payments) and sub
-- (Muse / staff: listings, agents, photos, videos — no payments).
-- Run once in Supabase SQL editor. Safe to re-run.

alter table public.admins add column if not exists role text not null default 'owner'
  check (role in ('owner', 'sub'));
alter table public.admins add column if not exists email text;
alter table public.admins add column if not exists label text;

-- Existing admins are owners.
update public.admins set role = 'owner' where role is null;

create or replace function public.is_owner()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.admins
    where user_id = (select auth.uid()) and role = 'owner'
  );
$$;

revoke execute on function public.is_owner() from public, anon;
grant execute on function public.is_owner() to authenticated;

-- Payments: owner only. Subs never see money.
drop policy if exists "Admin manages payments" on public.payments;
create policy "Owner manages payments"
  on public.payments for all to authenticated
  using ((select public.is_owner()))
  with check ((select public.is_owner()));

-- Owner can see and manage the whole admins table (add/revoke subs).
-- Subs still only see their own row (existing policy).
drop policy if exists "Owner manages admins" on public.admins;
create policy "Owner manages admins"
  on public.admins for all to authenticated
  using ((select public.is_owner()))
  with check ((select public.is_owner()));

select user_id, email, role, label from public.admins;
