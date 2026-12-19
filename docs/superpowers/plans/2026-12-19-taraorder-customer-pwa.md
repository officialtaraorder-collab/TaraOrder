# TaraOrder Customer PWA Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Scaffold a working Next.js customer PWA with a multi-category menu, modifiers, cart, verification UI, thermal receipt, live status, story-card export, and a production-ready Supabase schema.

**Architecture:** Use the App Router for three route groups, a typed local sample-data adapter for the first interactive pass, and Supabase SQL/RLS plus a server-side order creation function as the production boundary. Keep menu rendering and cart math data-driven so every category and modifier comes from schema-shaped records.

**Tech Stack:** Next.js App Router, TypeScript, Tailwind CSS, Framer Motion, Lucide React, Supabase, Cloudflare Turnstile, html-to-image, Vitest, React Testing Library.

**Spec:** `docs/superpowers/specs/2026-12-19-taraorder-customer-pwa-design.md`

## Global Constraints

- Mobile-first 1-column menu list, warm off-white light mode and deep-charcoal dark mode.
- Only one configurable accent token; no gradients, heavy glassmorphism, emoji headings, or bloat.
- UI motion lasts 150–300 ms and respects reduced-motion preferences.
- Customer, KDS, and admin routes are `/`, `/order/[id]`, `/kds`, and `/admin`.
- Signed table QR and daily PIN must be validated server-side before order insertion.
- RLS and explicit role grants protect every exposed Supabase table.
- The first pass uses local sample data unless Supabase credentials are supplied.

## Review Focus

- Unknown modifier selection: if an item has no modifiers, its add action must open the cart directly and never require a customization sheet. Test in `tests/customer/menu.test.tsx`.
- Required modifier omitted: checkout and add-to-cart must reject the item and show the exact missing-group name. Test in `tests/customer/modifiers.test.tsx`.
- Device pending-order limit: an over-limit checkout must return the non-hostile 15-minute limit message. Test in `tests/security/order-validation.test.ts`.
- Geofence outside radius: checkout must show "Looks like you're not at the café yet. Head over to place your order." Test in `tests/security/order-validation.test.ts`.
- Story-card export failure: native sharing unavailable or image generation failure must keep a usable Save Image fallback. Test in `tests/customer/story-card.test.tsx`.

---

### Task 1: Scaffold the Next.js PWA

**Files:**
- Create: `package.json`
- Create: `next.config.ts`
- Create: `postcss.config.mjs`
- Create: `tailwind.config.ts`
- Create: `tsconfig.json`
- Create: `app/layout.tsx`
- Create: `app/page.tsx`
- Create: `app/globals.css`
- Create: `app/manifest.ts`
- Create: `public/icon.svg`
- Create: `public/sw.js`
- Test: `tests/setup.ts`
- Test: `tests/customer/menu.test.tsx`

**Interfaces:**
- Consumes: none.
- Produces: `app/layout.tsx` exports the root layout and metadata; `app/page.tsx` renders `CustomerApp`; `app/globals.css` exposes all design-token CSS variables.

- [ ] **Step 1: Scaffold with `npx create-next-app@latest . --typescript --tailwind --eslint --app --src-dir=false --use-npm --import-alias="@/*"`**

Run: `npx create-next-app@latest . --typescript --tailwind --eslint --app --src-dir=false --use-npm --import-alias="@/*"`
Expected: the app is created in the workspace without overwriting the spec or plan.

- [ ] **Step 2: Install pinned UI dependencies**

Run: `npm install framer-motion lucide-react html-to-image && npm install -D vitest jsdom @testing-library/react @testing-library/jest-dom`
Expected: dependencies and `package-lock.json` exist.

- [ ] **Step 3: Add design tokens and fonts**

Add CSS variables for background, surface, border, text, muted, accent, and dark-mode equivalents in `app/globals.css`. Define Geist/Inter fallback text and JetBrains Mono prices. Set warm off-white and espresso accent defaults.

- [ ] **Step 4: Add PWA metadata and worker**

Create `app/manifest.ts` with standalone display and app metadata. Create `public/sw.js` that caches the shell and serves images safely; create `public/icon.svg`.

- [ ] **Step 5: Add the first failing menu test**

Write `tests/customer/menu.test.tsx` to assert category switching changes the rendered item list and a no-modifier item is added directly.

Run: `npm test -- tests/customer/menu.test.tsx`
Expected: FAIL until `CustomerApp` exists.

- [ ] **Step 6: Add the minimal root shell**

Create `app/layout.tsx` and `app/page.tsx` to render a client-ready `CustomerApp` placeholder.

Run: `npm test -- tests/customer/menu.test.tsx`
Expected: PASS.

### Task 2: Model the Dynamic Menu

**Files:**
- Create: `lib/types.ts`
- Create: `lib/sample-data.ts`
- Create: `components/customer/category-tabs.tsx`
- Create: `components/customer/menu-list.tsx`
- Create: `components/customer/menu-item-row.tsx`
- Test: `tests/customer/menu.test.tsx`

**Interfaces:**
- Consumes: `Category`, `MenuItem`, `ModifierGroup`, `ModifierOption`, `Station` from `lib/types.ts`.
- Produces: `getVisibleMenuItems(categories, items, categorySlug)`, `formatPrice(amount)`.

- [ ] **Step 1: Define typed domain records**

Add `lib/types.ts` with `Category`, `MenuItem`, `ModifierGroup`, `ModifierOption`, `ItemModifier`, `CartLine`, `OrderStatus`, and `Station = "bar" | "kitchen" | "both"`.

- [ ] **Step 2: Add failing category and price tests**

Extend `tests/customer/menu.test.tsx` to assert `All`, `Coffee`, `Pastries`, `Meals`, and `Merch` filters and peso formatting.

Run: `npm test -- tests/customer/menu.test.tsx`
Expected: FAIL for missing exports.

- [ ] **Step 3: Implement sample data**

Create at least one item for every category and attach reusable modifier records to drinks, pastry, meal, and merch items in `lib/sample-data.ts`.

- [ ] **Step 4: Implement category tabs and menu rows**

Create tabs with a Framer Motion sliding underline and compact left-thumbnail menu rows with a tactile add button.

Run: `npm test -- tests/customer/menu.test.tsx`
Expected: PASS.

### Task 3: Implement Modifiers and Cart

**Files:**
- Create: `components/customer/modifier-sheet.tsx`
- Create: `components/customer/cart-pill.tsx`
- Create: `components/customer/cart-sheet.tsx`
- Create: `lib/cart.ts`
- Test: `tests/customer/modifiers.test.tsx`
- Test: `tests/customer/cart.test.tsx`

**Interfaces:**
- Consumes: `MenuItem`, `ModifierGroup`, `ModifierOption`, `CartLine`.
- Produces: `calculateLineTotal(unitPrice, selectedOptionIds, groups, options)`, `addCartLine(cart, line)`, `getRequiredMissingGroups`.

- [ ] **Step 1: Write modifier and cart failing tests**

Assert required groups block add, option price deltas update totals, repeated identical lines merge, and no-modifier items add once.

Run: `npm test -- tests/customer/modifiers.test.tsx tests/customer/cart.test.tsx`
Expected: FAIL.

- [ ] **Step 2: Implement bottom sheet**

Create `modifier-sheet.tsx` with drag-to-dismiss, required options, option price labels, and an `Add · ₱total` action.

- [ ] **Step 3: Implement cart math**

Create `lib/cart.ts` with immutable total and missing-selection helpers.

- [ ] **Step 4: Implement cart surfaces**

Create the spring cart pill with vertical count ticker and cart sheet with smart pairings, nickname field, and checkout action.

Run: `npm test -- tests/customer/modifiers.test.tsx tests/customer/cart.test.tsx`
Expected: PASS.

### Task 4: Build the Verification and Receipt Flow

**Files:**
- Create: `app/order/[id]/page.tsx`
- Create: `components/customer/checkout-sheet.tsx`
- Create: `components/customer/thermal-receipt.tsx`
- Create: `components/customer/live-status.tsx`
- Create: `lib/order-validation.ts`
- Test: `tests/security/order-validation.test.ts`
- Test: `tests/customer/checkout.test.tsx`

**Interfaces:**
- Consumes: `CartLine`, `CheckoutRequest`, `OrderStatus`.
- Produces: `validateDistance(lat, lng, shopLat, shopLng, radiusMeters)`, `createOrderRequest(...)`.

- [ ] **Step 1: Write failing verification tests**

Assert outside-radius exact copy, over-two-pending exact limit copy, signed-QR/PIN rejection, and server-calculated total mismatch.

Run: `npm test -- tests/security/order-validation.test.ts tests/customer/checkout.test.tsx`
Expected: FAIL.

- [ ] **Step 2: Implement checkout UI**

Create the checkout sheet with cash/pay-first choice, nickname max length 15, PIN field, table badge, and Turnstile placeholder.

- [ ] **Step 3: Implement local validation adapter**

Create browser stubs for geolocation and device ID; map failures to clear, non-hostile messages.

- [ ] **Step 4: Implement receipt and status**

Create thermal printer reveal and live status stages `Received → Preparing → Ready for Pickup`.

Run: `npm test -- tests/security/order-validation.test.ts tests/customer/checkout.test.tsx`
Expected: PASS.

### Task 5: Implement Story Cards

**Files:**
- Create: `components/customer/story-card.tsx`
- Create: `lib/story-share.ts`
- Test: `tests/customer/story-card.test.tsx`

**Interfaces:**
- Consumes: `OrderReceipt`, `VibeBadge`, `StoryTemplate`.
- Produces: `renderStoryCard(element)`, `shareStoryImage(blob)`, `downloadStoryImage(blob)`.

- [ ] **Step 1: Write failing export/share tests**

Assert 9:16 dimensions, native share is called with a PNG file, and download fallback is called when native sharing is unavailable.

Run: `npm test -- tests/customer/story-card.test.tsx`
Expected: FAIL.

- [ ] **Step 2: Implement three templates**

Create minimal receipt, bold mono, and photo watermark templates with live nickname/vibe and itemized receipt data.

- [ ] **Step 3: Implement export helpers**

Use `html-to-image` to export a 1080×1920 PNG and native Web Share where available; otherwise trigger browser download.

Run: `npm test -- tests/customer/story-card.test.tsx`
Expected: PASS.

### Task 6: Add the Supabase Schema and Order Function Contract

**Files:**
- Create: `supabase/migrations/20261219100000_initial_cafe_schema.sql`
- Create: `supabase/functions/validate-order/index.ts`
- Create: `app/kds/page.tsx`
- Create: `app/admin/page.tsx`
- Test: `tests/security/order-validation.test.ts`

**Interfaces:**
- Consumes: Supabase Auth claims, signed QR token, Turnstile verification, browser geolocation, local device ID.
- Produces: server-validated order record, `order_items`, approval state, and KDS status updates.

- [ ] **Step 1: Write schema migration**

Create tables `settings`, `categories`, `menu_items`, `modifier_groups`, `modifier_options`, `item_modifiers`, `orders`, and `order_items`; include IDs, foreign keys, availability, station, sort order, and timestamps.

- [ ] **Step 2: Add indexes and constraints**

Index category/item lookup, order status/time, order-device/time, and station routing. Add positive prices, 15-character nickname, quantity > 0, and valid station/status check constraints.

- [ ] **Step 3: Enable RLS and explicit grants**

Enable RLS on every public table. Grant anon only public menu/settings reads and authenticated staff/admin operations through narrowly scoped policies. Put order writes behind the Edge Function.

- [ ] **Step 4: Implement the order validation function contract**

Verify Turnstile, signed QR, PIN, geofence, availability, modifier validity, server total, and pending device count before atomic order insertion.

- [ ] **Step 5: Add route shells for KDS and Admin**

Create protected route shells with visible pending/bar/kitchen tabs and admin CRUD placeholders.

- [ ] **Step 6: Run build and test suite**

Run: `npm test && npm run lint && npm run build`
Expected: all tests pass, lint reports no warnings, and the production build completes.
