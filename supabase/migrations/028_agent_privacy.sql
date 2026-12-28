-- Agent privacy: students deal with FUT Homes only. The public
-- (anon) key must never be able to read an agent's name, WhatsApp
-- number or photo — that is the supply list, and it invites
-- bypassing FUT Homes (and losing the markup).
--
-- Before this, policy "Anyone can read active agents" + a
-- table-level SELECT grant let anyone with the publishable key
-- query agents.name / agents.whatsapp directly via the API.
--
-- Public pages only need the badge checks (lib/public-data.ts:
-- id, is_trusted, long_time_poster, still_posting,
-- students_confirmed) plus is_active for the embedded filter.
-- Column-level grants enforce exactly that for anon.
--
-- Authenticated keeps table SELECT (admin screens read name /
-- whatsapp), but rows are admin-only: the old anyone-policy no
-- longer applies to authenticated, and "Admin manages agents"
-- (is_admin()) is the only authenticated path. Agent-portal
-- logins are not Supabase Auth users (token RPCs), so they are
-- unaffected. Payments code uses the secret key (bypasses RLS).
-- Safe to re-run.

-- Anon: badge-check columns only.
revoke select on public.agents from anon;
grant select (id, is_active, is_trusted, long_time_poster, still_posting, students_confirmed)
  on public.agents to anon;

-- Rows: anon sees active agents (badge checks); authenticated
-- sees agents only as admin, via "Admin manages agents".
drop policy if exists "Anyone can read active agents" on public.agents;
create policy "Anyone can read active agent badge checks"
  on public.agents for select to anon
  using (is_active);

select 'agent_privacy_setup' as result;
