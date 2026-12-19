# SDD ledger — plan: docs/superpowers/plans/2026-12-19-taraorder-customer-pwa.md

## Preflight

| Tasks | Shared files/interfaces | Result |
|---|---|---|
| Task 1 / Task 2 | `app/page.tsx` and `app/globals.css` are the root shell; Task 2 adds menu components under them | No contradiction. Task 2 consumes the shell rather than replacing it. |
| Task 2 / Task 3 | `MenuItem`, `ModifierGroup`, `CartLine`, and `calculateLineTotal` | No contradiction. Task 3 consumes types added by Task 2. |
| Task 3 / Task 4 | `CartLine`, checkout request, and cart sheet | No contradiction. Task 4 consumes cart totals and line records. |
| Task 4 / Task 5 | `OrderReceipt`, `OrderStatus`, and receipt data | Task 5 consumes the receipt-shaped order returned by Task 4. |
| Task 5 / Task 6 | Story card and order schema | No contradiction. Task 6 adds server-side persistence without changing the local receipt contract. |

Each task's tests match its stated implementation surface. The plan is internally consistent.

Task 1: fix round 1/5 (1 addressed, 0 open — service worker registration; commits 7631ff2..61cd3e3)
Task 1: complete (commits 2b6d180..61cd3e3, review clean)
Task 2: complete (commits 61cd3e3..726f829, review clean)
Task 3: fix round 1/5 (1 finding, 0 open — keep modifier sheet alive through add morph; commit 740d796)
Task 3: fix round 2/5 (1 finding, 0 open — guard repeated add taps and timer cleanup; commit 451ae58)
Task 3: complete (commits 726f829..451ae58, review clean)
Task 4: fix round 1/5 (3 findings addressed, 0 open — pendingCount, checkmark timing, geolocation blocking; commit 86bf7d9)
Task 4: complete (commits 451ae58..86bf7d9, review clean)
Task 5: fix round 1/5 (4 findings addressed, 0 open — receipt wiring, nickname, items, date, route matching; commit 1c0b862)
Task 5: complete (commits 86bf7d9..1c0b862, review clean)
Task 6: complete (commit 49ee1e2, tests: npm test → 42/42; npm run lint → pass; npm run build → pass)
Task 6: fix round 1/5 (5 findings addressed, 0 open — fail-closed PIN hash, Edge modifier validation, exact checkout lines, device advisory locks, exact line totals)
Task 6: fix round 2/5 (1 finding addressed, 0 open — reject fractional client cents and require exact integer-cent order totals)
Task 6: fix round 3/5 (4 findings addressed, 0 open — menu/pricing domain aligned to integer cents, checkout serialization uses cents, test fixtures use cents, report/ledger verification)
Task 6: fix round 4/5 (2 findings addressed, 0 open — invalid/unsafe cent values now throw instead of rendering as ₱0; no-modifier cart items now use integer-cent validation)
Task 6: fix round 5/5 (4 findings addressed, 0 open — geofencing is opt-in, pending limits use the configured window, order/item writes are atomic, and modifier purchase snapshots are stored)
Task 6: fix round 6/5 (2 findings addressed, 0 open — raw/wrapped settings normalize in the trigger, inactive modifier groups are rejected by the Edge Function)
Task 6: fix round 7/5 (1 finding addressed, 0 open — pending limit and window settings now require positive integers with matching fallbacks)
Task 6: fix round 8/5 (1 finding addressed, 0 open — out-of-range pending integer settings now fall back in SQL)
Task 6: fix round 9/5 (1 finding addressed, 0 open — Edge pending settings now match PostgreSQL integer bounds)
Task 6: complete (latest cents-contract fixes and re-review clean)
