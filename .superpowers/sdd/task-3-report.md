# Task 3 Report

## What Changed

- Added `C:\Users\jheraldkim\Documents\TaraOrder\.worktrees\taraorder-customer-pwa\lib\cart.ts`
  with `calculateLineTotal`, exact ordered-modifier cart merging through `addCartLine`, and
  required-group omission detection through `getRequiredMissingGroups`.
- Added `C:\Users\jheraldkim\Documents\TaraOrder\.worktrees\taraorder-customer-pwa\components\customer\modifier-sheet.tsx`
  with a springing bottom sheet, drag-to-dismiss, required-group messaging, live pricing,
  selected modifier controls, disabled incomplete adds, and a 650 ms checkmark add morph.
- Added `C:\Users\jheraldkim\Documents\TaraOrder\.worktrees\taraorder-customer-pwa\components\customer\cart-pill.tsx`
  with spring entrance, item count and total display, and vertical count ticker motion.
- Added `C:\Users\jheraldkim\Documents\TaraOrder\.worktrees\taraorder-customer-pwa\components\customer\cart-sheet.tsx`
  with line quantities, smart pairings, nickname input, cart total, drag-to-dismiss, and a
  checkout action that emits `taraorder:checkout` for Task 4 integration.
- Updated `C:\Users\jheraldkim\Documents\TaraOrder\.worktrees\taraorder-customer-pwa\components\customer-app.tsx`
  to integrate the modifier and cart surfaces, merge cart lines, track totals/count, and
  support direct and customized item adds.
- Added focused modifier and cart tests.

## Tests

1. `npm test -- tests/customer/modifiers.test.tsx tests/customer/cart.test.tsx`
   - Result: PASS
   - Output: `2 test files passed, 7 tests passed`.

2. `npm test`
   - Result: PASS
   - Output: `4 test files passed, 13 tests passed`.

3. `npm run lint`
   - Result: PASS
   - Output: `eslint .` completed with no errors or warnings.

4. `npm run build`
   - Result: PASS
   - Output: Next.js compiled successfully, TypeScript completed, and `/` and
     `/manifest.webmanifest` were prerendered successfully.

## Commit

- Base commit: `726f82953d6d85b2330ea17a2742d34f92e1cbca`
- Task commit: `31fa64bd07954c04902a26a184f42c0e2c5d253b`

## Concerns

- The checkout button dispatches a `taraorder:checkout` custom event; the actual checkout sheet
  remains deferred to Task 4 as required.

## Status

DONE

## Fix Round: Modifier Sheet Add Lifecycle

### Root Cause

`ModifierSheet` owned the 650 ms checkmark morph, but `CustomerApp` closed the sheet from
the `onAdd` callback immediately. This removed the success state before the settle timer
could complete.

### Fix

- Removed the immediate `setSelectedItem(null)` close from `CustomerApp`'s modified-line
  `onAdd` callback.
- Updated `ModifierSheet` so, after `onAdd`, the checkmark remains visible and `closeSheet`
  runs once in the existing 650 ms timeout.
- Added a fake-timer test proving `onAdd` is called first, `onClose` remains untouched at
  649 ms, and `onClose` runs exactly once at 650 ms.

### Verification

1. `npm test -- tests/customer/modifiers.test.tsx tests/customer/cart.test.tsx`
   - PASS
   - 2 test files passed, 8 tests passed.
2. `npm run lint`
   - PASS
   - `eslint .` completed with no errors or warnings.
3. `npm run build`
   - PASS
   - Next.js compiled successfully, TypeScript completed, and `/` plus
     `/manifest.webmanifest` were prerendered successfully.

### Fix Commit

- Parent report commit: `31fa64bd07954c04902a26a184f42c0e2c5d253b`

## Fix Round 2: Repeated Add Tap Guard

### Root Cause

`ModifierSheet` set `added=true` but repeated clicks could still execute `addLine` before
the added state was reflected in the DOM. That allowed multiple `onAdd` calls and scheduled
multiple close timers for a single add gesture.

### Fix

- Added a synchronous `addInFlightRef` guard so only the first add in the success window calls
  `onAdd`.
- Disabled the add button whenever `added` is true, in addition to guarding missing required
  selections.
- Stored the close timeout in a ref, cleared it before invoking close, and cancelled it on
  component unmount.
- Added a repeated-tap test that clicks the add button three times and expects exactly one
  `onAdd` call.

### Verification

1. `npm test -- tests/customer/modifiers.test.tsx tests/customer/cart.test.tsx`
   - PASS
   - 2 test files passed, 9 tests passed.
2. `npm run lint`
   - PASS
   - `eslint .` completed with no errors.
3. `npm run build`
   - PASS
   - Next.js compiled successfully, TypeScript completed, and `/` plus
     `/manifest.webmanifest` were prerendered successfully.

### Status

DONE
