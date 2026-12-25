-- IT rooms notifications: owner email + one-time email flags so the
-- received / listed / paid emails are never sent twice.
-- Run once in Supabase → SQL Editor → New query → paste → Run.
-- Safe to run more than once. The site works before this is run:
-- the form keeps the email in the application notes until then.

alter table public.it_applications add column if not exists email text
  check (email is null or email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$');
alter table public.it_applications add column if not exists emailed_received_at timestamptz;
alter table public.it_applications add column if not exists emailed_listed_at timestamptz;
alter table public.it_applications add column if not exists emailed_paid_at timestamptz;

notify pgrst, 'reload schema';

select 'ok' as it_email_setup;
