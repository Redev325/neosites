-- NeoSites owner-managed admin roles and comment moderation.

create table if not exists public.neosites_admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  granted_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now()
);

create index if not exists neosites_admins_granted_by_idx
  on public.neosites_admins (granted_by);

alter table public.neosites_admins enable row level security;

-- Public read access is only for rendering ADMIN badges. Only the owner may
-- grant or revoke roles; clients cannot update role rows or grant themselves.
revoke all on table public.neosites_admins from anon, authenticated;
grant select on table public.neosites_admins to anon, authenticated;
grant insert, delete on table public.neosites_admins to authenticated;

create or replace function private.is_neosites_admin()
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select exists (
    select 1
    from public.neosites_admins a
    where a.user_id = (select auth.uid())
  );
$$;

revoke all on function private.is_neosites_admin() from public, anon;
grant execute on function private.is_neosites_admin() to authenticated;

drop policy if exists "NeoSites admins are public for badge display" on public.neosites_admins;
create policy "NeoSites admins are public for badge display"
  on public.neosites_admins
  for select
  to anon, authenticated
  using (true);

drop policy if exists "Only owner can grant NeoSites admins" on public.neosites_admins;
create policy "Only owner can grant NeoSites admins"
  on public.neosites_admins
  for insert
  to authenticated
  with check (
    (select private.is_neosites_owner())
    and granted_by = (select auth.uid())
    and user_id <> (select auth.uid())
  );

drop policy if exists "Only owner can revoke NeoSites admins" on public.neosites_admins;
create policy "Only owner can revoke NeoSites admins"
  on public.neosites_admins
  for delete
  to authenticated
  using ((select private.is_neosites_owner()));

-- Admins may post with their existing (including anonymous) identity and may
-- delete any comment. Authors retain their existing ability to delete their
-- own comments, while the owner always has full comment moderation rights.
drop policy if exists "Visitors can post comments" on public.neosites_comments;
drop policy if exists "Authors or owner can delete comments" on public.neosites_comments;

create policy "Visitors can post comments"
  on public.neosites_comments
  for insert
  to authenticated
  with check (
    author_user_id = (select auth.uid())
    and (
      coalesce(((select auth.jwt()) ->> 'is_anonymous')::boolean, false)
      or (select private.is_neosites_owner())
      or (select private.is_neosites_admin())
    )
  );

create policy "Authors owners and admins can delete comments"
  on public.neosites_comments
  for delete
  to authenticated
  using (
    author_user_id = (select auth.uid())
    or (select private.is_neosites_owner())
    or (select private.is_neosites_admin())
  );
