-- Support nested replies on NeoSites comments.
-- Replies are comments with a parent_comment_id. A composite FK ensures the
-- parent is on the same card; cascading deletion removes the entire subtree.

alter table public.neosites_comments
  add column if not exists parent_comment_id uuid;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conrelid = 'public.neosites_comments'::regclass
      and conname = 'neosites_comments_id_card_id_unique'
  ) then
    alter table public.neosites_comments
      add constraint neosites_comments_id_card_id_unique
      unique (id, card_id);
  end if;

  if not exists (
    select 1
    from pg_constraint
    where conrelid = 'public.neosites_comments'::regclass
      and conname = 'neosites_comments_parent_same_card_fkey'
  ) then
    alter table public.neosites_comments
      add constraint neosites_comments_parent_same_card_fkey
      foreign key (parent_comment_id, card_id)
      references public.neosites_comments (id, card_id)
      on delete cascade;
  end if;

  if not exists (
    select 1
    from pg_constraint
    where conrelid = 'public.neosites_comments'::regclass
      and conname = 'neosites_comments_parent_not_self_check'
  ) then
    alter table public.neosites_comments
      add constraint neosites_comments_parent_not_self_check
      check (parent_comment_id is null or parent_comment_id <> id);
  end if;
end;
$$;

create index if not exists neosites_comments_parent_comment_id_idx
  on public.neosites_comments (parent_comment_id);
