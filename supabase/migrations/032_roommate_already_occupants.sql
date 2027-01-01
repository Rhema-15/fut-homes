-- Roommate spots left (2027-01-01, Giftobosss feedback): a room of
-- 3 may already hold the applicant + one person, with 1 spot left.
-- already_occupants counts everyone already in the room INCLUDING
-- the applicant; spots left = occupants - already_occupants.
-- Legacy rows keep null; admin asks instead of guessing.
alter table public.roommate_applications
  add column if not exists already_occupants integer
    check (
      already_occupants is null
      or (
        already_occupants between 1 and 3
        and (occupants is null or already_occupants < occupants)
      )
    );

select 'ok' as roommate_already_occupants_setup;
