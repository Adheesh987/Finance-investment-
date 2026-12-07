-- Invest Desk accounts: run once in Supabase -> SQL Editor -> New query -> Run.
-- Passwords are handled by Supabase Auth (salted bcrypt hashes); this app never sees or stores them.

create table if not exists public.portfolios (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  username   text not null unique check (username ~ '^[A-Za-z0-9_]{3,20}$'),
  watch      jsonb not null default '[]'::jsonb,
  sim        jsonb,
  profile    jsonb,
  compare    jsonb,
  updated_at timestamptz not null default now(),
  constraint portfolios_size check (pg_column_size(sim) < 300000 and pg_column_size(watch) < 20000)
);

-- Each person can only ever see and change their own row.
alter table public.portfolios enable row level security;
alter table public.portfolios force row level security;
drop policy if exists "read own"   on public.portfolios;
drop policy if exists "insert own" on public.portfolios;
drop policy if exists "update own" on public.portfolios;
drop policy if exists "delete own" on public.portfolios;
create policy "read own"   on public.portfolios for select to authenticated using (auth.uid() = user_id);
create policy "insert own" on public.portfolios for insert to authenticated with check (auth.uid() = user_id);
create policy "update own" on public.portfolios for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "delete own" on public.portfolios for delete to authenticated using (auth.uid() = user_id);
revoke all on public.portfolios from anon;
-- newer Supabase projects don't grant table access to signed-in users by default: grant exactly what the app needs
grant select, insert, update, delete on table public.portfolios to authenticated;
revoke truncate, references, trigger on table public.portfolios from authenticated;

-- Lets the sign-up form check if a username is free, without exposing anyone's data.
create or replace function public.username_available(name text)
returns boolean language sql security definer set search_path = public stable as $$
  select name ~ '^[A-Za-z0-9_]{3,20}$'
     and not exists (select 1 from public.portfolios where lower(username) = lower(name));
$$;
revoke all on function public.username_available(text) from public;
grant execute on function public.username_available(text) to anon, authenticated;

-- Case-insensitive uniqueness for usernames.
create unique index if not exists portfolios_username_lower on public.portfolios (lower(username));


-- ---------------------------------------------------------------------------------------------
-- Invite-only access and mandatory two-step sign-in (applied 2026-12-03 via migration
-- "invite_only_access_and_mfa"): see that migration in Supabase for the full definitions:
--   public.invites (personal one-time links), public.members (who has access, owner/member),
--   is_member(), is_owner(), mfa_ok(), check_invite(code), trigger invite_required on auth.users,
--   and portfolio policies that require an active member with an aal2 (authenticator) session.

-- Applied later via migrations (see Supabase dashboard): open sign-up with owner approval (members.status),
-- and the Help-page chat: public.messages (RLS: own thread or owner, two-step sign-in required, 20 messages/hour limit).
