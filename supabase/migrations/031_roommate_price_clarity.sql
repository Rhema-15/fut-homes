-- Roommate price clarity (2027-01-01): has-room students enter the
-- TOTAL rent for the whole room and how many people share it.
-- budget remains the incoming person's owner share
-- (total_rent / occupants), so matching and public cards keep
-- working. Legacy rows keep nulls; admin flags them to confirm
-- whether budget was total rent or share. Never guess.
alter table public.roommate_applications
  add column if not exists total_rent integer check (total_rent is null or (total_rent > 0 and total_rent <= 10000000)),
  add column if not exists occupants integer check (occupants is null or occupants between 2 and 4);

select 'ok' as roommate_price_clarity_setup;
