# TaraOrder Production Completion Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Complete the TaraOrder PWA by replacing demo-only production boundaries with typed Supabase-backed customer, KDS, and admin flows.

**Architecture:** Add a thin Supabase adapter layer for browser and staff operations, keep the existing sample-data path as an explicit fallback only when public credentials are absent, and route all order mutations through the existing Edge Function. Use Supabase Auth with `app_metadata` role claims for staff/admin authorization, Realtime for live orders, and server-only Edge credentials for writes.

**Tech Stack:** Next.js App Router, TypeScript, Tailwind CSS, Framer Motion, Supabase, Supabase Auth, Supabase Realtime, Cloudflare Turnstile, Vitest, React Testing Library.

**Spec:** `docs/superpowers/specs/2026-12-19-taraorder-customer-pwa-design.md`

## Global Constraints

- Preserve the mobile-first editorial customer UI and existing 150–300 ms motion behavior.
- Never expose Supabase `service_role`, secret, or Edge Function secret keys in browser code.
- Keep sample data as an explicitly configured fallback; do not silently use it when configured Supabase credentials fail.
- Customer order writes go only through `validate-order`; KDS/admin mutations require authenticated staff roles.
- Authorization uses Supabase `app_metadata`/server-controlled claims, never editable `user_metadata`.
- RLS and explicit grants remain mandatory on every public table.
- Live geofencing remains disabled until valid cafe coordinates and radius settings are configured.
- KDS and admin must show actionable loading, empty, permission-denied, and retry states.

## Review Focus

- Missing Supabase credentials: the app must show a clear configuration state or keep the documented demo fallback, never fail with a success-shaped fake order.
- Invalid or stale staff session: KDS/admin must deny access and send the user to sign-in rather than rendering live data.
- Realtime reconnect: new order and status updates must remain consistent after subscribe/resubscribe and must not duplicate cards.
- Payment approval: cash orders remain `pending` until staff approval; pay-first remains a placeholder until provider integration is configured.
- Order route refresh: `/order/[id]` must recover live order status and itemized receipt data from Supabase when local receipt storage is missing.
- KDS station routing: bar and kitchen filters must show only the correct station; `both` items must appear in both stations.
- Admin mutation failure: category/menu/modifier/settings changes must keep a visible error and preserve existing UI state.

---

### Task 1: Add Supabase Browser/Auth Contracts

**Files:**
- Create: `lib/supabase/client.ts`
- Create: `lib/supabase/server.ts`
- Create: `lib/supabase/auth.ts`
- Create: `lib/supabase/types.ts`
- Create: `.env.example`
- Modify: `package.json`
- Modify: `package-lock.json`
- Test: `tests/security/supabase-contract.test.ts`

**Interfaces:**
- Consumes: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, optional legacy `NEXT_PUBLIC_SUPABASE_ANON_KEY`.
- Produces: `createBrowserSupabaseClient()`, `createServerSupabaseClient()`, `getStaffSession()`, `isStaffRole()`.

- [ ] **Step 1: Add failing contract tests**

Write tests asserting the browser key is restricted to publishable/legacy anon env names, the service-role key is absent from browser modules, staff authorization reads `app_metadata.role`, and missing credentials produce a clear unavailable result.

Run: `npm test -- tests/security/supabase-contract.test.ts`
Expected: FAIL because the Supabase modules do not exist.

- [ ] **Step 2: Install pinned Supabase packages**

Run: `npm install @supabase/supabase-js@latest @supabase/ssr@latest`
Expected: dependencies and lockfile include pinned versions.

- [ ] **Step 3: Implement browser/server/client contracts**

Create the Supabase clients and role helpers. Browser code may use only public configuration. Server code may read auth cookies and never return service-role credentials.

- [ ] **Step 4: Add environment template**

Add `.env.example` with public URL/publishable key, Turnstile site key, and no secret keys.

- [ ] **Step 5: Verify contract tests**

Run: `npm test -- tests/security/supabase-contract.test.ts`
Expected: PASS.

### Task 2: Replace the Customer Menu with a Supabase Adapter

**Files:**
- Create: `lib/supabase/menu.ts`
- Modify: `components/customer-app.tsx`
- Modify: `lib/types.ts`
- Test: `tests/customer/supabase-menu.test.tsx`
- Test: `tests/customer/menu.test.tsx`

**Interfaces:**
- Produces: `loadCafeCatalog()` returning active categories, active menu items, active modifier groups/options/item attachments, and public settings.
- Preserves: `getVisibleMenuItems` and `calculateLineTotal` behavior.

- [ ] **Step 1: Add failing catalog adapter tests**

Test active-only filtering, category sort order, item-to-modifier attachment, unavailable items, and missing-credentials fallback behavior.

Run: `npm test -- tests/customer/supabase-menu.test.tsx tests/customer/menu.test.tsx`
Expected: FAIL because `loadCafeCatalog` and adapter UI wiring do not exist.

- [ ] **Step 2: Implement catalog adapter**

Fetch active categories, active items, modifiers, item attachments, and public settings. Map database cents to `CentAmount`.

- [ ] **Step 3: Wire customer menu loading**

In `CustomerApp`, load the catalog on mount. Keep sample data only behind an explicit `NEXT_PUBLIC_TARAORDER_DEMO=true` mode. Show retry/error states for configured credentials that fail.

- [ ] **Step 4: Verify menu tests**

Run: `npm test -- tests/customer/supabase-menu.test.tsx tests/customer/menu.test.tsx`
Expected: PASS.

### Task 3: Submit Orders Through Supabase and Restore Live Status

**Files:**
- Modify: `components/customer/checkout-sheet.tsx`
- Modify: `components/customer-app.tsx`
- Modify: `app/order/[id]/page.tsx`
- Create: `lib/supabase/orders.ts`
- Create: `lib/supabase/realtime.ts`
- Test: `tests/customer/supabase-checkout.test.tsx`
- Test: `tests/customer/checkout.test.tsx`

**Interfaces:**
- Produces: `submitValidatedOrder(request)`, `loadCustomerOrder(orderId)`, `subscribeToOrder(orderId, callback)`.
- Consumes: existing `CheckoutRequest` and `LocalReceipt`.

- [ ] **Step 1: Add failing live checkout/status tests**

Test Edge Function invocation payload, no direct order-table writes, 403/429/500 error mapping, live status transitions, and receipt recovery when local storage is empty.

Run: `npm test -- tests/customer/supabase-checkout.test.tsx tests/customer/checkout.test.tsx`
Expected: FAIL.

- [ ] **Step 2: Implement order submission adapter**

Call `validate-order` with the exact checkout payload. Never write to `orders` or `order_items` directly from the browser.

- [ ] **Step 3: Implement live order route**

Load receipt/order details for `/order/[id]`, subscribe to its realtime row, and reconcile status updates. Preserve the local demo fallback only in demo mode.

- [ ] **Step 4: Verify checkout/status tests**

Run: `npm test -- tests/customer/supabase-checkout.test.tsx tests/customer/checkout.test.tsx`
Expected: PASS.

### Task 4: Implement the Staff KDS

**Files:**
- Modify: `app/kds/page.tsx`
- Create: `components/kds/kds-board.tsx`
- Create: `components/kds/order-card.tsx`
- Create: `lib/supabase/kds.ts`
- Create: `app/login/page.tsx`
- Test: `tests/kds/kds.test.tsx`

**Interfaces:**
- Produces: `loadKdsOrders(stationFilter)`, `transitionOrder(orderId, nextStatus)`, `subscribeToKdsOrders(callback)`.
- Requires: staff role in `app_metadata.role`.

- [ ] **Step 1: Add failing KDS tests**

Test All/Bar/Kitchen/Pending filters, station routing including `both`, approve/preparing/ready/done transitions, denied non-staff sessions, and realtime deduplication.

Run: `npm test -- tests/kds/kds.test.tsx`
Expected: FAIL.

- [ ] **Step 2: Implement staff auth gate**

Add sign-in and app-role guard. Use Supabase Auth session claims and deny access unless `app_metadata.role` is `staff` or `admin`.

- [ ] **Step 3: Implement realtime KDS board**

Load order cards and subscribe to order/order-item changes. Gate all status mutations behind staff authorization and server-side policies/RPCs.

- [ ] **Step 4: Implement tactile status controls**

Add filter tabs, station cards, approve/preparing/ready/done actions, and a subtle new-order chime only after a user gesture or configured browser permission.

- [ ] **Step 5: Verify KDS tests**

Run: `npm test -- tests/kds/kds.test.tsx`
Expected: PASS.

### Task 5: Implement the Protected Admin Dashboard

**Files:**
- Modify: `app/admin/page.tsx`
- Create: `components/admin/admin-shell.tsx`
- Create: `lib/supabase/admin.ts`
- Create: `lib/supabase/settings.ts`
- Test: `tests/admin/admin.test.tsx`

**Interfaces:**
- Produces: category/item/modifier CRUD, sold-out toggles, theme/geofence/PIN settings, and daily sales summary.
- Requires: admin role in `app_metadata.role`.

- [ ] **Step 1: Add failing admin tests**

Test denied non-admin access, daily PIN validation, sold-out toggle, category sort order, geofence coordinate/radius validation, and sales totals.

Run: `npm test -- tests/admin/admin.test.tsx`
Expected: FAIL.

- [ ] **Step 2: Implement admin auth gate**

Reuse staff session helpers but require `app_metadata.role === "admin"`; no editable user metadata is trusted.

- [ ] **Step 3: Implement admin CRUD and settings**

Add category/menu/modifier editors, availability toggles, theme/accent settings, geofence settings, and daily PIN hash generation. Keep mutations in server-authorized Supabase paths or protected RPCs.

- [ ] **Step 4: Implement sales summary**

Compute the current-day sales from completed/approved order records according to server-authorized reporting data.

- [ ] **Step 5: Verify admin tests**

Run: `npm test -- tests/admin/admin.test.tsx`
Expected: PASS.

### Task 6: Harden Supabase Schema and Deployment Contracts

**Files:**
- Modify: `supabase/migrations/20261219100000_initial_cafe_schema.sql`
- Modify: `supabase/functions/validate-order/index.ts`
- Create: `supabase/migrations/20261220000000_staff_admin_rpcs.sql`
- Create: `docs/deployment/taraorder-supabase.md`
- Test: `tests/security/supabase-deployment.test.ts`

**Interfaces:**
- Produces: staff/admin RPCs, order self-read by opaque token, realtime authorization policies, and migration/deployment verification.

- [ ] **Step 1: Add failing deployment contracts**

Test staff/admin RPC role checks, order self-read rules, service-role-only mutations, realtime publication scope, and environment-variable documentation.

Run: `npm test -- tests/security/supabase-deployment.test.ts`
Expected: FAIL.

- [ ] **Step 2: Add staff/admin SQL contracts**

Add migration functions with app-metadata role checks and narrow policies/RLS. Do not create separate authorization data in user metadata.

- [ ] **Step 3: Document configuration/deployment**

Document environment variables, table migration, Edge Function deployment, Turnstile secrets, signed QR setup, staff role provisioning, and production smoke tests.

- [ ] **Step 4: Run source verification**

Run `npm test`, `npm run lint`, and `npm run build`.
Expected: PASS. Live Supabase execution remains separately gated by project credentials.

### Task 7: Whole-App Review and Release

**Files:**
- Modify: only files changed by Tasks 1–6
- Test: all existing and new tests

- [ ] **Step 1: Run the full suite**

Run `npm test`
Expected: 0 failures.

- [ ] **Step 2: Run lint and build**

Run `npm run lint` and `npm run build`
Expected: 0 lint/build failures.

- [ ] **Step 3: Dispatch whole-branch code review**

Review customer Supabase fallback, auth role enforcement, RLS/RPC boundaries, realtime behavior, station routing, integer cents, and UI states.

- [ ] **Step 4: Complete branch integration**

Use the finishing-a-development-branch workflow to merge, open a PR, or preserve the branch according to the user's chosen integration option.
