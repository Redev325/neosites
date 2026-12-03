# NeoSites Supabase setup

This folder contains the database migration for shared NeoSites cards and comments.

## What it sets up

- Public read access for published cards and their comments.
- Authenticated visitors can post comments using Supabase Anonymous Auth (no email form is needed).
- Only the single account configured in `neosites_site_settings.owner_user_id` can create, edit, or delete cards.
- Comment authors can delete their own comments; the configured site owner can moderate comments.
- Row Level Security (RLS) enforces permissions in the database, not just in browser JavaScript.

## Remaining project setup

1. Create or connect a Supabase project.
2. Enable **Anonymous Sign-Ins** in Supabase Authentication settings so guest visitors can post comments without an email address.
3. Create the NeoSites owner as a Supabase Auth user. This is a backend identity; it does not add an email field to the NeoSites account form.
4. Set that Auth user's UUID as the one allowed owner by running this in the SQL Editor:

```sql
insert into public.neosites_site_settings (singleton, owner_user_id)
values (true, 'PASTE_OWNER_AUTH_USER_UUID_HERE'::uuid)
on conflict (singleton)
do update set owner_user_id = excluded.owner_user_id,
              updated_at = now();
```

5. Apply `migrations/20261202190000_shared_cards_comments.sql`.
6. Add the project's URL and publishable (anon) key to the public site configuration. Never put a Supabase `service_role` or secret key in GitHub Pages.

The owner UUID should be created and configured from the trusted Supabase dashboard/management connection. Do not identify the owner by a localStorage ID: browser storage can be edited by visitors and is not a security boundary.
