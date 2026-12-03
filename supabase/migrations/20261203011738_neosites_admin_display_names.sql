-- Store a safe public label for each NeoSites admin badge.
alter table public.neosites_admins
  add column if not exists display_name text not null default 'Admin';

alter table public.neosites_admins
  drop constraint if exists neosites_admins_display_name_length;

alter table public.neosites_admins
  add constraint neosites_admins_display_name_length
  check (char_length(btrim(display_name)) between 1 and 32);
