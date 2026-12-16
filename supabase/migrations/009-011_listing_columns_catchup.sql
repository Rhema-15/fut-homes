-- Catch-up for SQL 009, 010 and 011 (their files were never added to the repo).
-- Adds the listing columns the admin form saves. Without them, older code
-- threw away amenities and fees on every save.
-- Safe to run more than once: it skips columns that already exist.
-- Supabase → SQL Editor → New query → paste → Run.

-- 009: who the roommate should be, for shared rooms (female / male / any)
alter table public.listings add column if not exists roommate_gender text;

-- 010: rent period when it isn't a full year (e.g. 6 months)
alter table public.listings add column if not exists rent_months integer;

-- 011: top location students search by (gk, dama, gidan_painti, bosso, gidan_mangoro)
alter table public.listings add column if not exists location text;

-- 007 again, in case it was never run (amenities and fees)
alter table public.listings add column if not exists amenities text[] not null default '{}';
alter table public.listings add column if not exists agent_fee integer;
alter table public.listings add column if not exists caution_fee integer;

-- Make Supabase notice the new columns straight away.
notify pgrst, 'reload schema';

select 'ok' as listing_columns_catchup;
