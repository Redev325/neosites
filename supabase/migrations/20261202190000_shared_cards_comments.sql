-- NeoSites shared cards and public comments
-- Apply this migration in the Supabase SQL Editor.

create table if not exists public.neosites_site_settings (
  singleton boolean primary key default true check (singleton),
  owner_user_id uuid not null references auth.users(id) on delete restrict,
  updated_at timestamptz not null default now()
);

create table if not exists public.neosites_cards (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(btrim(title)) between 1 and 70),
  description text not null default '',
  content_html text not null default '',
  owner_user_id uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint neosites_cards_content_size check (octet_length(content_html) <= 200000)
);

create table if not exists public.neosites_comments (
  id uuid primary key default gen_random_uuid(),
  card_id uuid not null references public.neosites_cards(id) on delete cascade,
  author_user_id uuid not null references auth.users(id) on delete cascade,
  author_name text not null check (char_length(btrim(author_name)) between 1 and 32),
  body text not null check (char_length(btrim(body)) between 1 and 1200),
  created_at timestamptz not null default now()
);

create index if not exists neosites_cards_created_at_idx
  on public.neosites_cards (created_at desc);
create index if not exists neosites_comments_card_created_idx
  on public.neosites_comments (card_id, created_at asc);

create or replace function public.is_neosites_owner()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.neosites_site_settings s
    where s.singleton = true
      and s.owner_user_id = auth.uid()
  );
$$;

revoke all on function public.is_neosites_owner() from public;
grant execute on function public.is_neosites_owner() to anon, authenticated;

alter table public.neosites_site_settings enable row level security;
alter table public.neosites_cards enable row level security;
alter table public.neosites_comments enable row level security;

-- No direct public read/write policy is created for site settings.
-- The owner lookup is exposed only as a boolean security-definer function.

drop policy if exists "Published cards are public" on public.neosites_cards;
create policy "Published cards are public"
  on public.neosites_cards
  for select
  to anon, authenticated
  using (true);

drop policy if exists "Only the configured owner can create cards" on public.neosites_cards;
create policy "Only the configured owner can create cards"
  on public.neosites_cards
  for insert
  to authenticated
  with check (
    public.is_neosites_owner()
    and owner_user_id = auth.uid()
  );

drop policy if exists "Only the configured owner can edit cards" on public.neosites_cards;
create policy "Only the configured owner can edit cards"
  on public.neosites_cards
  for update
  to authenticated
  using (public.is_neosites_owner() and owner_user_id = auth.uid())
  with check (public.is_neosites_owner() and owner_user_id = auth.uid());

drop policy if exists "Only the configured owner can delete cards" on public.neosites_cards;
create policy "Only the configured owner can delete cards"
  on public.neosites_cards
  for delete
  to authenticated
  using (public.is_neosites_owner() and owner_user_id = auth.uid());

drop policy if exists "Comments are public" on public.neosites_comments;
create policy "Comments are public"
  on public.neosites_comments
  for select
  to anon, authenticated
  using (true);

drop policy if exists "Signed-in visitors can comment" on public.neosites_comments;
create policy "Signed-in visitors can comment"
  on public.neosites_comments
  for insert
  to authenticated
  with check (
    auth.uid() is not null
    and author_user_id = auth.uid()
  );

drop policy if exists "Authors or owner can delete comments" on public.neosites_comments;
create policy "Authors or owner can delete comments"
  on public.neosites_comments
  for delete
  to authenticated
  using (
    author_user_id = auth.uid()
    or public.is_neosites_owner()
  );

grant select on public.neosites_cards to anon, authenticated;
grant insert, update, delete on public.neosites_cards to authenticated;
grant select on public.neosites_comments to anon, authenticated;
grant insert, delete on public.neosites_comments to authenticated;
