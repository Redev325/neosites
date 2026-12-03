-- Owner-managed Walmart role for NeoSites badge display only.
-- This role does not grant admin or comment-moderation permissions.

create table if not exists public.neosites_walmart_roles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  granted_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now()
);

create index if not exists neosites_walmart_roles_granted_by_idx
  on public.neosites_walmart_roles (granted_by);

alter table public.neosites_walmart_roles enable row level security;

revoke all on table public.neosites_walmart_roles from anon, authenticated;
grant select on table public.neosites_walmart_roles to anon, authenticated;
grant insert, delete on table public.neosites_walmart_roles to authenticated;

drop policy if exists "Walmart roles are public for badge display" on public.neosites_walmart_roles;
create policy "Walmart roles are public for badge display"
  on public.neosites_walmart_roles
  for select
  to anon, authenticated
  using (true);

drop policy if exists "Only owner can grant Walmart role" on public.neosites_walmart_roles;
create policy "Only owner can grant Walmart role"
  on public.neosites_walmart_roles
  for insert
  to authenticated
  with check (
    (select private.is_neosites_owner())
    and granted_by = (select auth.uid())
    and user_id <> (select auth.uid())
  );

drop policy if exists "Only owner can revoke Walmart role" on public.neosites_walmart_roles;
create policy "Only owner can revoke Walmart role"
  on public.neosites_walmart_roles
  for delete
  to authenticated
  using ((select private.is_neosites_owner()));
