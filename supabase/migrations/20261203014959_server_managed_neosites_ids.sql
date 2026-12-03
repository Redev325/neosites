-- Make NeoSites IDs server-assigned and resolvable by the owner.
-- Client-supplied NS IDs are never accepted as identity claims.

create or replace function private.assign_neosites_id(
  p_user_id uuid,
  p_metadata jsonb
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_owner_id uuid;
  v_neo_id text;
  v_display_name text;
begin
  select s.owner_user_id
    into v_owner_id
  from public.neosites_site_settings s
  where s.singleton = true;

  if p_user_id = v_owner_id then
    v_neo_id := 'NS-0000000000000001';
    v_display_name := 'Owner';
  else
    v_display_name := left(btrim(coalesce(p_metadata ->> 'display_name', 'Member')), 32);
    if v_display_name = '' then
      v_display_name := 'Member';
    end if;

    loop
      v_neo_id := 'NS-' || upper(substr(replace(pg_catalog.gen_random_uuid()::text, '-', ''), 1, 16));
      exit when not exists (
        select 1
        from public.neosites_user_ids existing
        where existing.neo_id = v_neo_id
      );
    end loop;
  end if;

  insert into public.neosites_user_ids (neo_id, user_id, display_name)
  values (v_neo_id, p_user_id, v_display_name)
  on conflict (user_id) do nothing;
end;
$$;

revoke all on function private.assign_neosites_id(uuid, jsonb) from public, anon, authenticated;

create or replace function private.handle_neosites_auth_user_created()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.assign_neosites_id(new.id, new.raw_user_meta_data);
  return new;
end;
$$;

revoke all on function private.handle_neosites_auth_user_created() from public, anon, authenticated;

drop trigger if exists on_auth_user_created_assign_neosites_id on auth.users;
create trigger on_auth_user_created_assign_neosites_id
  after insert on auth.users
  for each row
  execute procedure private.handle_neosites_auth_user_created();

-- Backfill accounts that existed before server-assigned IDs were enabled.
do $$
declare
  v_user record;
begin
  for v_user in
    select u.id, u.raw_user_meta_data
    from auth.users u
  loop
    perform private.assign_neosites_id(v_user.id, v_user.raw_user_meta_data);
  end loop;
end;
$$;

-- The owner may resolve all IDs; every other account may read only its own.
drop policy if exists "Owner can resolve NeoSites IDs" on public.neosites_user_ids;
drop policy if exists "Only owner can link NeoSites IDs" on public.neosites_user_ids;
drop policy if exists "Only owner can unlink NeoSites IDs" on public.neosites_user_ids;
drop policy if exists "Users can read own NeoSites ID or owner can read all" on public.neosites_user_ids;

alter table public.neosites_user_ids enable row level security;
revoke all on table public.neosites_user_ids from anon, authenticated;
grant select on table public.neosites_user_ids to authenticated;

create policy "Users can read own NeoSites ID or owner can read all"
  on public.neosites_user_ids
  for select
  to authenticated
  using (
    user_id = (select auth.uid())
    or (select private.is_neosites_owner())
  );
