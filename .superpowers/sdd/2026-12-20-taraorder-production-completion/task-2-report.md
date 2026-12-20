# Task 2 Report

## Status
Completed Task 2 in the `taraorder-production-completion` worktree.

## Implementation
- Added `lib/supabase/menu.ts` with `loadCafeCatalog()`.
- The adapter fetches active categories, active menu items, active modifier groups, available options, item attachments, and public settings.
- Database `*_cents` and option values are mapped to integer `CentAmount` values.
- Active category and item results are sorted, inactive and unavailable records are excluded, and item modifier attachments are filtered to active items/groups.
- Added `CafeCatalog` to `lib/types.ts` without changing `getVisibleMenuItems` or `calculateLineTotal`.
- Replaced direct sample-data rendering in `CustomerApp` with mounted catalog loading.
- Added accessible loading and unavailable states plus a retry action.
- Sample data is used only when `NEXT_PUBLIC_TARAORDER_DEMO=true` and credentials are missing.
- Configured credential or network failures remain unavailable and never silently substitute sample data.
- Browser configuration continues to use only existing publishable/anonymous credential support; no service-role credential is referenced.

## TDD
- Added catalog adapter tests in `tests/customer/supabase-menu.test.tsx`.
- Observed the initial red run fail because `lib/supabase/menu.ts` did not exist.
- Added `CustomerApp` unavailable-state coverage in `tests/customer/menu.test.tsx`.
- Observed the UI test fail before wiring because no retry/unavailable state existed.
- Implemented the adapter and wiring, then passed targeted and full suites.

## Verification
- `npm test -- tests/customer/supabase-menu.test.tsx tests/customer/menu.test.tsx`: 2 files passed, 9 tests passed.
- `npm test`: 10 files passed, 63 tests passed.
- `npm run lint`: passed.
- `npm run build`: passed; Next.js type checking and static/dynamic route generation succeeded.

## Concerns
- No live Supabase project credentials or network endpoint were available in this verification environment, so live database/RLS behavior was validated through the adapter fixtures and existing Supabase contract tests rather than an end-to-end remote query.

## Fix Round 1

### Status
Completed the configured-client-construction failure fix.

### Changes
- Check URL and publishable/anonymous key presence before constructing the Supabase client.
- Allow demo sample data only when credentials are absent and demo mode is enabled.
- Report `missing_credentials` only when URL/key configuration is absent; client-construction and configured client failures return `fetch_error`.
- Added regression coverage for configured credentials whose client constructor throws while demo mode is enabled.

### TDD and Verification
- Confirmed the regression test failed before the implementation because the thrown constructor was converted to missing credentials and demo sample data was returned.
- `npm test -- tests/customer/supabase-menu.test.tsx tests/customer/menu.test.tsx`: 2 files passed, 10 tests passed.
- `npm test`: 10 files passed, 64 tests passed.
- `npm run lint`: passed.
- `npm run build`: passed.

### Concerns
- The existing limitation remains: no live Supabase credentials were available for remote integration verification.
