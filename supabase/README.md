# NeoSites Supabase

This folder contains the database migrations and setup notes for shared NeoSites cards and public comments.

## Live project

- Project: **NeoSites** in **Redev325's Org**
- Project ref: `swejcozkzalxuanokrby`
- Frontend client: `neosites-client.js`
- Only the public publishable key is included in the static frontend. Never put a Supabase `service_role` or secret key in GitHub Pages.

## What is implemented

- The homepage loads shared cards from Supabase for all visitors.
- Card pages load shared card content and list public comments.
- Visitors can post comments through Supabase Anonymous Auth without entering an email address or password.
- Only the permanent Auth user mapped in `neosites_site_settings` can create, edit, or delete shared cards.
- Comment authors can delete their own comments; the configured owner can moderate comments.
- Row Level Security (RLS) enforces permissions in PostgreSQL. The localStorage ID `NS-0000000000000001` is not a security credential.

## Finish activation

1. In the Supabase Dashboard, open Authentication settings and enable **Allow anonymous sign-ins**. This allows guests to comment without email or password. Anonymous identities are temporary to that browser/device and cannot be recovered after clearing site data, signing out, or switching devices. Supabase recommends CAPTCHA or Turnstile to reduce abuse of anonymous sign-ins. See the [official anonymous sign-ins guide](https://supabase.com/docs/guides/auth/auth-anonymous).
2. In **Authentication → Users**, create one permanent Auth user for the NeoSites owner. This credential is used only in the private owner database sign-in panel on the NeoSites homepage. The public NeoSites username/password account creation form remains email-free.
3. Sign in to the NeoSites homepage using the local owner account `NS-0000000000000001`. Enter the permanent Auth user's email and password in the private owner database access panel.
4. On first sign-in, the homepage shows a SQL statement containing that Auth user's UUID. Copy it and run it once in the Supabase SQL Editor. This sets the single configured owner in `neosites_site_settings`.
5. Return to the NeoSites homepage. The Create Card control becomes available once both owner checks succeed.

## Migrations

The following migrations are already applied to the live project:

- `20261203004227_shared_cards_comments.sql`
- `20261203004749_optimize_comment_policy.sql`

## Security notes

- The owner is checked against a server-side row protected by RLS, not against editable browser storage or user metadata.
- The owner lookup function is in the non-exposed `private` schema and uses `SECURITY INVOKER`.
- Anonymous visitors can insert comments only for their own Auth user ID.
- Do not expose service-role or secret keys in frontend code.
