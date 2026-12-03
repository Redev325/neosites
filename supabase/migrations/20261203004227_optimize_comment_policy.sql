-- Optimize the anonymous comment policy's JWT lookup.
drop policy if exists "Visitors can post comments" on public.neosites_comments;
create policy "Visitors can post comments"
  on public.neosites_comments
  for insert
  to authenticated
  with check (
    author_user_id = (select auth.uid())
    and (
      coalesce(((select auth.jwt()) ->> 'is_anonymous')::boolean, false)
      or (select private.is_neosites_owner())
    )
  );
