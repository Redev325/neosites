-- Permit comment pages to identify the configured OWNER and show its role badge.
-- Only the singleton owner ID and settings timestamp are exposed.

grant select on public.neosites_site_settings to anon, authenticated;

drop policy if exists "Owner identity is public for comment role badges"
  on public.neosites_site_settings;

create policy "Owner identity is public for comment role badges"
  on public.neosites_site_settings
  for select
  to anon, authenticated
  using (singleton = true);
