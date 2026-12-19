# Task 4 Report

## What Changed

- Added `lib/order-validation.ts` with Haversine geofence validation, the exact outside-café
  copy, pending-device limit validation and copy, signed-table and daily-PIN checks,
  order-total validation, and `createOrderRequest`.
- Added `components/customer/checkout-sheet.tsx` with signed-table enforcement, daily PIN,
  cash/pay-first selection, 15-character nickname handling, geolocation, Turnstile
  placeholder, local device ID generation, pending-limit messaging, and the place-order
  spinner-to-checkmark morph.
- Added `components/customer/thermal-receipt.tsx` for the thermal-printer receipt reveal.
- Added `components/customer/live-status.tsx` for Received, Preparing, and Ready for Pickup
  stages with a pulsing active dot.
- Added `app/order/[id]/page.tsx` as the dynamic order receipt/status route.
- Integrated the checkout sheet and confirmation receipt/status view into
  `components/customer-app.tsx` through the existing checkout event.
- Added focused order-validation and checkout-flow tests.
- Did not implement Supabase writes or story-card export.

## Tests

1. `npm test -- tests/security/order-validation.test.ts tests/customer/checkout.test.tsx`
   - Result: PASS
   - Output: `2 test files passed, 8 tests passed`.

2. `npm test`
   - Result: PASS
   - Output: `6 test files passed, 23 tests passed`.

3. `npm run lint`
   - Result: PASS
   - Output: `eslint .` completed with no errors or warnings.

4. `npm run build`
   - Result: PASS
   - Output: Next.js compiled successfully, TypeScript completed, and routes for `/`,
     `/_not-found`, `/manifest.webmanifest`, and `/order/[id]` were generated.

## Commit

- Base commit: `451ae58`
- Task commit: `fa40758`

## Concerns

- Supabase persistence, server-side verification, and real Turnstile verification are
  intentionally deferred; the checkout uses local browser stubs/placeholders as required.
- The implementation uses a local, non-hostile pending-device limit copy:
  "You already have 2 pending orders. Please wait 15 minutes before placing another."

## Status

DONE

## Fix Round 1

### Fixes

- Passed `pendingCount` into the real `CustomerApp` checkout flow and incremented it
  after a completed place-order action. The checkout sheet continues to enforce
  `validatePendingDeviceLimit(pendingCount)` before any order is placed.
- Split the spinner, checkmark, and completion sequence so the checkmark state is
  rendered for 450 ms after the 650 ms placing transition, before
  `onPlaceOrder`, receipt, submit, or `onComplete` callbacks run.
- Blocked checkout when geolocation is unavailable or denied and added the exact
  non-hostile location message:
  "Location access is needed to place an order. Allow location access and try again."

### Verification

1. `npm test -- tests/security/order-validation.test.ts tests/customer/checkout.test.tsx`
   - Result: PASS
   - Output: `2 test files passed, 12 tests passed`.

2. `npm test`
   - Result: PASS
   - Output: `6 test files passed, 27 tests passed`.

3. `npm run lint`
   - Result: PASS
   - Output: `eslint .` completed with no errors or warnings.

4. `npm run build`
   - Result: PASS
   - Output: Next.js compiled successfully, TypeScript completed, and routes for `/`,
     `/_not-found`, `/manifest.webmanifest`, and `/order/[id]` were generated.

### Status

DONE
