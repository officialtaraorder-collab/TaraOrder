# Task 6 Report

## Status

DONE_WITH_CONCERNS

## What changed

- Added `supabase/migrations/20261219100000_initial_cafe_schema.sql` with:
  - the required `settings`, `categories`, `menu_items`, `modifier_groups`, `modifier_options`, `item_modifiers`, `orders`, and `order_items` tables;
  - price, quantity, station, status, nickname, and pending-device constraints/indexes;
  - RLS policies and explicit grants for public catalog/settings reads and `service_role` order access;
  - a database trigger that prevents a device from accumulating more than the configured pending-order limit.
- Added `supabase/functions/validate-order/index.ts` as the checkout server contract.
  - It validates the signed table token, nickname, daily PIN, Turnstile token, geofence, pending-device limit, menu availability, modifier membership/availability, and client/server totals.
  - Order and order-item writes use `SUPABASE_SERVICE_ROLE_KEY`; no credentials are stored in source.
- Added protected-contract route shells:
  - `app/kds/page.tsx` exposes All, Bar, Kitchen, and Pending Approval filters plus protected auth/realtime contracts.
  - `app/admin/page.tsx` exposes Categories, Menu, Modifiers, Theme, Geofence, PIN, and Sales placeholders plus protected auth/CRUD contracts.
- Added nickname and Turnstile validation helpers in `lib/order-validation.ts`.
- Added Task 6 contract tests in `tests/security/task-6-contract.test.ts` and expanded the order-validation test.

## Tests

### Red test before implementation

Command:

```text
npm test -- --run tests/security/order-validation.test.ts tests/security/task-6-contract.test.ts
```

Output:

```text
Test Files  2 failed (2)
Tests       6 failed | 4 passed (10)
```

The failures were the missing nickname/Turnstile helpers and missing migration, Edge Function, KDS, and admin files.

### Targeted green test

Command:

```text
npm test -- --run tests/security/order-validation.test.ts tests/security/task-6-contract.test.ts
```

Output:

```text
Test Files  2 passed (2)
Tests       10 passed (10)
```

### Required verification commands

Command:

```text
npm test
```

Output:

```text
Test Files  8 passed (8)
Tests       42 passed (42)
```

Command:

```text
npm run lint
```

Output:

```text
> taraorder-customer-pwa@0.1.0 lint
> eslint .
```

Exit status: 0.

Command:

```text
npm run build
```

Output:

```text
▲ Next.js 16.5.3 (Turbopack)
...
Compiled successfully
Finished TypeScript
Generating static pages (6/6)
Route (app)
├ ○ /
├ ○ /_not-found
├ ○ /admin
├ ○ /kds
├ ○ /manifest.webmanifest
└ ƒ /order/[id]
```

Exit status: 0.

## Commit

- Implementation commit: `49ee1e2` (`feat(task-6): add schema and route shells`)
- Documentation/report commit: this report and ledger update commit.

## Concerns

- No Supabase project credentials or local Supabase CLI project were available, so the migration and Edge Function were not deployed or executed against a live database.
- The signed-table format and environment names are intentionally contract-level; production deployment must configure `TABLE_SIGNING_SECRET`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `TURNSTILE_SECRET_KEY`, and the corresponding settings rows.
- The route shells are intentionally placeholders and do not implement live staff authentication, CRUD mutations, realtime subscriptions, or fake credentials.
