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

# Fix Round 1

## Status

DONE

## Findings addressed

1. The Edge Function now rejects missing or malformed `daily_pin_hash` settings and compares the submitted PIN against a valid 64-character lowercase SHA-256 hash.
2. Modifier validation now checks exact checkout-line keys, rejects duplicate modifier IDs, validates allowed membership and availability, and enforces required/min/max/single-group cardinality.
3. Checkout serialization now sends only `menuItemId`, `quantity`, and `selectedModifierIds`; the Edge Function rejects unknown or incomplete line fields before reading IDs or modifiers.
4. The pending-order trigger acquires `pg_advisory_xact_lock(hashtextextended(coalesce(new.device_id, ''), 0))` before its pending-count check.
5. The schema requires `line_total_cents = unit_price_cents * quantity`, and the Edge Function derives and validates the same exact line total and order total.

## Verification

- Red test: the new Task 6 fix-contract assertions and checkout-line serialization test failed before implementation.
- `npm test`: 8 test files passed, 47 tests passed.
- `npm run lint`: passed.
- `npm run build`: passed.

No live Supabase deployment or database execution was available; verification remains source-contract and build-time validation.

# Fix Round 2

## Status

DONE

## Findings addressed

1. The Edge Function now requires `checkout.total` to be a non-negative safe integer in cents. It no longer multiplies and rounds the client total; `10.001` is rejected rather than being rounded to `1000` cents.
2. The client order-total contract now requires both client and server totals to be non-negative safe integers and compares them exactly. `createOrderRequest` throws for fractional-cent totals.
3. Server menu prices, modifier deltas, line totals, and accumulated order totals are checked with `Number.isSafeInteger` and cannot contain fractional or unsafe-cent arithmetic.

## Verification

- Red test: the integer-cent contract assertions failed before implementation.
- Targeted tests: 17 tests passed across the Task 6 security contract suites.
- `npm test`: 8 test files passed, 49 tests passed.
- `npm run lint`: passed.
- `npm run build`: passed.

No live Supabase deployment or database execution was available; verification remains source-contract and build-time validation.

# Fix Round 3

## Status

DONE

## Findings addressed

1. Menu prices and modifier price deltas are now stored and computed as integer cents in the customer UI domain. Display formatting converts cents to peso strings only at presentation boundaries.
2. `createOrderRequest` now sends an exact integer-cent checkout total derived from cart line cents and validates line quantity, unit-price cents, line totals, and the supplied total against the derived cart total.
3. Checkout request types distinguish serialized checkout lines from full cart lines and identify totals and stored prices as cent amounts. The Edge Function remains the authoritative exact validator and continues comparing the submitted `checkout.total` cents directly against `serverTotalCents`.
4. Customer tests and fixtures now use cent-based values, including modifier totals and cart/receipt totals, while preserving the existing peso-formatted UI output.

## Verification

- Targeted cents/checkout tests: 7 test files passed, 48 tests passed.
- `npm test`: 8 test files passed, 50 tests passed.
- `npm run lint`: passed.
- `npm run build`: passed.

No live Supabase deployment or database execution was available; verification remains source-contract, unit-test, lint, and build-time validation.

# Fix Round 7

## Status

DONE

## Findings addressed

1. Edge pending-limit and pending-window settings now require positive integer values.
2. The SQL trigger applies matching fallback behavior for missing, invalid, fractional, zero, and negative values.

## Verification

- Pending settings contract: 13 tests passed.
- `npm test`: 8 test files passed, 55 tests passed.
- `npm run lint`: passed.
- `npm run build`: passed.

# Fix Round 8

## Status

DONE

## Findings addressed

1. SQL pending settings now handle both invalid text and PostgreSQL integer out-of-range exceptions.
2. The trigger falls back to 2 pending orders or 15 minutes instead of aborting order creation.

## Verification

- Out-of-range settings contract: 13 tests passed.
- `npm test`: 8 test files passed, 55 tests passed.
- `npm run lint`: passed.
- `npm run build`: passed.

# Fix Round 9

## Status

DONE

## Findings addressed

1. Edge pending-limit and pending-window settings now reject values above PostgreSQL's 32-bit integer maximum.
2. Out-of-range values match the SQL trigger fallback behavior.

## Verification

- PostgreSQL integer-bound contract: 13 tests passed.
- `npm test`: 8 test files passed, 55 tests passed.
- `npm run lint`: passed.
- `npm run build`: passed.

# Fix Round 6

## Status

DONE

## Findings addressed

1. GPS fields are optional in the Edge checkout contract and required only when geofencing is enabled.
2. The atomic RPC owns order-item order IDs and receives no client `order_id`.
3. Checkout pending-limit messaging accepts configurable limits and wait windows.
4. The SQL trigger normalizes both wrapped and raw JSONB setting values.
5. The Edge Function rejects inactive modifier groups in addition to unavailable options.

## Verification

- Final consistency contract: 13 tests passed.
- `npm test`: 8 test files passed, 54 tests passed.
- `npm run lint`: passed.
- `npm run build`: passed.

No live Supabase deployment or database execution was available; verification remains source-contract, unit-test, lint, and build-time validation.

# Fix Round 5

## Status

DONE

## Findings addressed

1. Checkout geofencing is opt-in and no longer uses fixed café coordinates; the Edge Function enforces geofencing only when `geofence_enabled` is true.
2. Edge Function pending-device queries and the database trigger both use `pending_device_minutes` for windowed counts.
3. Order and order-item writes now use the `create_order_atomic` SQL RPC so an item failure rolls back the order insert.
4. Order items now persist `selected_modifier_ids` plus a JSON modifier snapshot containing ID, name, and purchase-time price delta.

## Verification

- Red test: the whole-branch security contract assertions failed before implementation.
- Targeted security tests: 2 test files passed, 20 tests passed.
- `npm test`: 8 test files passed, 53 tests passed.
- `npm run lint`: passed.
- `npm run build`: passed.

No live Supabase deployment or database execution was available; verification remains source-contract, unit-test, lint, and build-time validation.

# Fix Round 4

## Status

DONE

## Findings addressed

1. `calculateLineTotal` now rejects invalid base prices, invalid selected modifier deltas, modifier sum overflow, and line-total overflow instead of continuing with an unsafe cents value.
2. `formatPrice` now throws `RangeError` for negative, fractional, or unsafe cents instead of silently displaying `₱0`.
3. No-modifier cart items pass their base price through `calculateLineTotal` before insertion.
4. Focused modifier-pricing tests cover invalid base prices, fractional/negative/unsafe modifier deltas, overflow, and unsafe formatting values.

## Verification

- Red test: the focused cents-validation assertion failed before implementation.
- Targeted test: 1 test file passed, 7 tests passed.
- `npm test`: 8 test files passed, 51 tests passed.
- `npm run lint`: passed.
- `npm run build`: passed.

No live Supabase deployment or database execution was available; verification remains source-contract, unit-test, lint, and build-time validation.
