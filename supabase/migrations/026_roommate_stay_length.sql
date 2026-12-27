-- Roommate matching: length of stay + make-listing.
-- A has-room application is basically a listing (SpareRoom shows
-- "Available <date>, Minimum term, Maximum term" on every room ad),
-- so it needs: move-in date, how long the share covers in months,
-- permission to list publicly, and the listing it became.
-- budget is the TOTAL share price for stay_months.
-- Legacy applications keep nulls; admin shows "not stated — ask"
-- and Rhema can fill the values in from Admin → Roommates.
-- Run once in Supabase → SQL Editor → New query → paste → Run.
-- Safe to run more than once. The site keeps working before this
-- runs: new applications save with the period written into their
-- note until these columns exist, and Make listing stays disabled.

alter table public.roommate_applications
  add column if not exists move_in_date date,
  add column if not exists stay_months integer
    check (stay_months is null or stay_months between 1 and 12),
  add column if not exists listing_permission boolean not null default false,
  add column if not exists listing_id uuid
    references public.listings (id) on delete set null;

create index if not exists roommate_applications_listing_idx
  on public.roommate_applications (listing_id);

notify pgrst, 'reload schema';

select 'ok' as roommate_stay_length_setup;
