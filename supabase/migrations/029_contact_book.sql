-- Contact Book: every person who messages FUT Homes (name + number,
-- email optional), with a status, what they are looking for, a
-- follow-up date and notes, so Customer Support can work a daily
-- queue. Safe to run more than once.
alter table public.contacts alter column email drop not null;
alter table public.contacts add column if not exists status text not null default 'looking';
alter table public.contacts add column if not exists looking_for text check (looking_for is null or char_length(looking_for) <= 300);
alter table public.contacts add column if not exists follow_up_on date;
alter table public.contacts add column if not exists notes text check (notes is null or char_length(notes) <= 2000);
alter table public.contacts add column if not exists last_contacted_at timestamptz;
do $$ begin
  alter table public.contacts add constraint contacts_status_check
    check (status in ('unreplied','follow_up','looking','done'));
exception when duplicate_object then null; end $$;
create index if not exists contacts_status_idx on public.contacts (status);
create index if not exists contacts_follow_up_idx on public.contacts (follow_up_on) where follow_up_on is not null;
create index if not exists contacts_whatsapp_idx on public.contacts (whatsapp) where whatsapp is not null;
notify pgrst, 'reload schema';
select 'ok' as contact_book_setup;
