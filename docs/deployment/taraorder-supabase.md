# TaraOrder Supabase Production Deployment

## Environment variables

Browser/Next.js variables are publishable only:

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
- `NEXT_PUBLIC_TURNSTILE_SITE_KEY`

Server-only Supabase and Edge secrets:

- `SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY`
- `TABLE_SIGNING_SECRET`
- `TURNSTILE_SECRET_KEY`

Never prefix `SUPABASE_SERVICE_ROLE_KEY`, `TABLE_SIGNING_SECRET`, or
`TURNSTILE_SECRET_KEY` with `NEXT_PUBLIC`. Keep them only in hosted Supabase
Edge secrets or the server deployment environment.

## Local migration

Install the Supabase CLI and start the local stack:

```bash
supabase start
supabase db reset
```

The migration chain includes the initial schema and staff/admin RPC contracts.
To apply pending migrations to the local database:

```bash
supabase migration up
```

Use the printed local project URL and publishable key in `.env.local`.

## Hosted migration

Link the hosted project and push migrations:

```bash
supabase link --project-ref <project-ref>
supabase db push
```

Confirm that `public.orders` and `public.order_items` are RLS-enabled and that
customer roles have no public select policy or grant. Staff select access and
status transitions use `app_metadata.role` from the authenticated JWT. Admin
mutations require `app_metadata.role = "admin"`; never use `user_metadata`.

Provision a staff or admin account with the Supabase Admin API or SQL so the
role is written server-side to `auth.users.app_metadata`, for example:

```sql
update auth.users
set raw_app_meta_data =
  coalesce(raw_app_meta_data, '{}'::jsonb) || '{"role":"staff"}'::jsonb
where email = 'staff@example.com';
```

Use `"admin"` instead for an administrator. Re-authenticate after role changes
because JWT claims reflect the updated app metadata.

## Edge Function deployment

Set server secrets before deploying:

```bash
supabase secrets set \
  SUPABASE_URL=https://<project-ref>.supabase.co \
  SUPABASE_SERVICE_ROLE_KEY=<service-role-key> \
  TABLE_SIGNING_SECRET=<long-random-secret> \
  TURNSTILE_SECRET_KEY=<turnstile-secret>
```

Deploy both functions:

```bash
supabase functions deploy validate-order
supabase functions deploy customer-order
```

`validate-order` performs signed QR, Turnstile, PIN, geofence, availability,
modifier, integer-cent, pending-limit, and atomic order validation. It is the
only customer order creation path. `customer-order` accepts only an opaque
order UUID and reads through the service role so customers do not receive
direct table grants or public order policies.

## Turnstile

Create a Cloudflare Turnstile widget and set the public site key in
`NEXT_PUBLIC_TURNSTILE_SITE_KEY`. Set the server verification secret in
`TURNSTILE_SECRET_KEY` as a Supabase Edge secret. Reject checkout if the
challenge cannot be verified.

## Signed QR

Generate each table QR payload as `base64url(payload).base64url(HMAC-SHA256(
TABLE_SIGNING_SECRET, payload))`, where payload JSON contains `table` and
numeric `exp`. The Edge validator requires the table name to match and the
expiry to be in the future. Rotate `TABLE_SIGNING_SECRET` when QR codes are
reissued.

## Realtime

Publish only `public.orders` for Supabase Realtime. Keep
`public.order_items` out of publication and behind staff RLS. The KDS subscribes
only through an authenticated staff/admin JWT. Public and anonymous order
subscriptions are denied.

## Production smoke tests

1. Run `npm test`, `npm run lint`, and `npm run build`.
2. Open a signed table QR and submit an order through `validate-order`.
3. Verify Turnstile rejection by omitting or forging the challenge token.
4. Use the returned opaque order UUID in `customer-order`; verify no direct
   anonymous REST read is possible.
5. Sign in as staff and confirm the KDS can read and transition orders.
6. Sign in as a non-staff account and confirm staff RPCs and order policies fail.
7. Sign in as admin and verify settings/menu mutations succeed; verify staff
   cannot perform admin mutations.
8. Confirm Realtime delivers order updates only to staff/admin subscribers.
9. Confirm no service-role secret appears in browser bundles or `.env` values
   prefixed with `NEXT_PUBLIC`.
