-- Walmart role holders can delete any comment.
-- Keep a single DELETE policy so permissions are easy to audit.

create or replace function private.is_neosites_walmart()
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select exists (
    select 1
    from public.neosites_walmart_roles w
    where w.user_id = (select auth.uid())
  );
$$;

revoke all on function private.is_neosites_walmart() from public, anon;
grant execute on function private.is_neosites_walmart() to authenticated;

drop policy if exists "Authors owners admins and Walmart can delete comments"
  on public.neosites_comments;
drop policy if exists "Authors owners admins and Walmart role can delete comments"
  on public.neosites_comments;
drop policy if exists "Authors owners and admins can delete comments"
  on public.neosites_comments;

create policy "Authors owners admins and Walmart role can delete comments"
  on public.neosites_comments
  for delete
  to authenticated
  using (
    author_user_id = (select auth.uid())
    or (select private.is_neosites_owner())
    or (select private.is_neosites_admin())
    or (select private.is_neosites_walmart())
  );
