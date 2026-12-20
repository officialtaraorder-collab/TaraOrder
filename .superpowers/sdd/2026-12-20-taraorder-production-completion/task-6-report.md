# Task 6 Report

## Summary

Implemented the Task 6 Supabase production contracts:

- Added `supabase/migrations/20261220000000_staff_admin_rpcs.sql` for staff/admin
  SQL authorization, order RLS, RPC grants, and narrow Realtime publication.
- Hardened the `customer-order` Edge Function to require an exact `orderId`
  object shape and a canonical opaque UUID before service-role lookup.
- Removed `order_items` from Supabase Realtime publication in the KDS migration.
- Added the deployment guide at
  `docs/deployment/taraorder-supabase.md`.
- Added `tests/security/supabase-deployment.test.ts` for the deployment contract.

## Authorization contract

Staff and admin checks use `auth.jwt()->'app_metadata'->>'role'` or equivalent
claims. No SQL or application authorization reads `user_metadata`. Staff can
read/transition orders; admin-only RPCs cover settings and catalog mutations.
RPC functions revoke `public` and `anon` execution and grant `authenticated`,
with each function enforcing the required role again.

## Order-read and credential contract

Customer order lookup goes through `customer-order`, not public REST order
grants. The Edge Function accepts an opaque UUID and uses
`SUPABASE_SERVICE_ROLE_KEY` only in the Deno server environment. The browser
uses publishable Supabase configuration and no NEXT_PUBLIC service-role key.
`validate-order` remains the service-role-only atomic order creation path.

## Realtime contract

Only `public.orders` is published to `supabase_realtime`. `order_items` is
explicitly removed from publication. Staff-visible table RLS is enforced by
the `app_metadata.role` claim.

## TDD evidence

Red phase:

- Added the deployment contract test first.
- Targeted run failed 6 tests because the migration and deployment guide did
  not exist.
- A follow-up realtime contract run failed because the KDS migration added
  `order_items` to Realtime.

Green phase:

- Added the staff/admin migration and deployment guide.
- Hardened the customer-order request shape.
- Removed order-items publication.
- Targeted deployment contract tests pass: 7/7.

## Verification

- `npm test -- tests/security/supabase-deployment.test.ts`: 7 tests passed.
- `npm test`: 15 test files passed, 115 tests passed.
- `npm run lint`: passed.
- `npm run build`: passed.

## Deployment documentation

The deployment guide documents:

- Local migration and hosted migration commands.
- Edge Function deployment and required server secrets.
- Turnstile public and secret configuration.
- Signed table QR payload and secret rotation.
- Server-side staff/admin role provisioning via `app_metadata`.
- Realtime scope and public order-read restrictions.
- Production smoke tests.

## Self-review findings

- The migration chain remains compatible with later KDS/admin migrations that
  refine or expand existing RPCs.
- Public order reads are revoked and no public order policy is created.
- Service-role credentials are absent from `.env.example` and browser code.
- The customer Edge Function rejects unknown top-level fields.
- Live hosted Supabase execution and role provisioning were not performed
  because project credentials are outside source verification.

## Concerns / follow-ups

- Hosted migrations and Edge deployment still require a linked Supabase project.
- Staff/admin roles must be provisioned in `auth.users.app_metadata`, then the
  affected account must re-authenticate.
- Production `TABLE_SIGNING_SECRET`, `TURNSTILE_SECRET_KEY`, and
  `SUPABASE_SERVICE_ROLE_KEY` must be set in the Edge secret environment.
- Live Realtime and smoke tests remain separately gated on hosted credentials.

## Round 1/5 follow-up

- Strengthened the customer-order source contract to assert that only the
  `orderId` request field is accepted.
- Asserted that `isOpaqueOrderId(orderId)` is called before the service-role
  key lookup.
- Targeted test: `npm test -- tests/security/supabase-deployment.test.ts`
  passed (7 tests).
- Full test suite: `npm test` passed (15 files, 115 tests). Vitest emitted its
  existing jsdom environment-performance advisory.
