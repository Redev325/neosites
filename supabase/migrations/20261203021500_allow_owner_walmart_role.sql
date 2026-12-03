-- Allow the configured owner to assign the Walmart role to their own account.
-- Role management remains owner-only and the Walmart role grants no admin powers.

drop policy if exists "Only owner can grant Walmart role"
  on public.neosites_walmart_roles;

create policy "Only owner can grant Walmart role"
  on public.neosites_walmart_roles
  for insert
  to authenticated
  with check (
    (select private.is_neosites_owner())
    and granted_by = (select auth.uid())
  );
