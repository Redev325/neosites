# NeoSites Supabase setup

This folder contains the database migration for shared NeoSites cards and public comments.

## What it sets up

- Everyone, including signed-out guests, can read published cards and comments.
- Visitors can comment through Supabase Anonymous Auth without entering an email address or password.
- Only the single permanent Supabase Auth identity configured as the NeoSites owner can create, edit, or delete cards.
- Comment authors can delete their own comments; the configured owner can moderate comments.
- Row Level Security (RLS) enforces permissions in the database. The localStorage value `NS-0000000000000001` is not used as a security credential.

## Setup steps

1. Create a Supabase project in the chosen organization.
2. In Supabase Authentication settings, enable **Anonymous Sign-Ins** so guests can comment without an email address. Supabase anonymous users are temporary to that browser/device; they cannot recover the same identity after clearing browser data or signing out.
3. Create a permanent Auth identity for the NeoSites owner using a provider you control. This is separate from the public NeoSites username/password form; the site does not need to add an email field for visitors.
4. Apply `migrations/20261202190000_shared_cards_comments.sql`.
5. In the SQL Editor, set the permanent owner's Auth UUID:

```sql
insert into public.neosites_site_settings (singleton, owner_user_id)
values (true, 'PASTE_OWNER_AUTH_USER_UUID_HERE'::uuid)
on conflict (singleton)
do update set owner_user_id = excluded.owner_user_id,
              updated_at = now();
```

6. Add the project's URL and publishable key to the public site client configuration. Never put a Supabase `service_role` or secret key in GitHub Pages.

## Security notes

- The owner is checked against a server-side row protected by RLS, not against editable browser storage or user metadata.
- The owner lookup function is in the non-exposed `private` schema and uses `SECURITY INVOKER`.
- Anonymous visitors can insert comments only for themselves; the client uses Supabase Anonymous Auth to obtain their user ID.
- Enable CAPTCHA or Turnstile for anonymous sign-ins before opening comments to the public, and review Supabase Auth rate limits.
