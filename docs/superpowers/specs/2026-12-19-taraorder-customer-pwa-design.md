# TaraOrder Customer PWA Design

## Intent

Build the first complete, mobile-first café ordering experience for customers who arrive through a table QR code or direct link. The first build prioritizes a fast counter-side order: scan, choose, customize, review, verify, and receive a thermal-style confirmation.

## Confirmed Product Decisions

- The café name is treated as an admin-configurable shop setting, not a fixed brand string. The prototype uses "Tara Café" only as a neutral editable placeholder.
- Checkout offers both cash at counter and a pay-first placeholder flow.
- Geofencing is included as configurable infrastructure, but the prototype does not enforce a fixed café coordinate until coordinates and radius are supplied.
- Signed table QR parameters and a daily counter PIN are required in the production validation contract.

## Goals

- Make menu scanning and item customization feel immediate on phones.
- Support categories and modifier groups that are data-driven rather than coffee-specific.
- Provide tactile confirmation for every primary action.
- Include a complete visual prototype for cart, modifiers, receipt reveal, live status, and 9:16 story sharing.
- Define a secure Supabase/KDS architecture that keeps order creation server-validated.

## Non-goals

- Production payment gateway settlement.
- Staff authentication or full CMS implementation in the first visual pass.
- A real geofence without confirmed café coordinates.
- Remote order delivery or logistics.

## Anti-goals

- No purple/pink/neon gradients or glowing effects.
- No marketing hero, dense dashboard framing, or generic centered action popups.
- No emoji-led heading treatment or repetitive AI-style cards.
- No hardcoded coffee-only item assumptions in the data model or UI.

## Product Moment

The primary success moment is standing at a café table, finding a drink or meal quickly, adding it with one crisp interaction, opening a compact bottom sheet only when customization is needed, and seeing the cart total update before checkout.

## Visual System

### Palette

- Warm background: `#FAF9F6`
- Quiet surface: `#F2F0EC`
- Hairline border: `rgba(0, 0, 0, 0.07)`
- Ink: `#141413`
- Muted: `#6E6D6A`
- Deep espresso accent: `#3E2723`
- Dark charcoal background: `#121212`
- Dark surface: `#1C1C1C`

The accent is editable in Supabase and is the only strong color. It is used for the active category underline, primary buttons, and limited status emphasis.

### Typography

- UI and headings: Inter, with tight tracking and medium-to-semibold weights.
- Prices and order metadata: JetBrains Mono.

The interface uses a compact content scale, avoiding oversized headings. The shop name remains a quiet brand lockup in the top bar.

### Layout

```text
+------------------------------------------------+
| Shop name                    T-04       theme |
+------------------------------------------------+
| All | Coffee | Non-Coffee | Pastries | Meals  |
|================================================|
| [thumb]  Spanish Latte                 ₱145  +|
|          Double espresso, milk                 |
|------------------------------------------------|
| [thumb]  Croissant                     ₱120  +|
|          Butter, oven warmed                   |
|------------------------------------------------|
| [thumb]  Matcha Latte                  ₱165  +|
|          Ceremonial matcha, milk               |
+------------------------------------------------+
|              2 items • ₱310   View Order →    |
+------------------------------------------------+
```

Mobile uses a single compact menu list. Desktop presents the same list with a restrained right-side cart context rather than turning the menu into a grid.

### Visual Principles

- One memorable element is the receipt/ticket motion, not a decorative hero.
- Dividers and direct item rows encode scan-friendly hierarchy.
- Borders replace heavy shadows.
- Motion is reserved for state changes: add, sheet, cart count, checkout, receipt, and status.
- Bottom sheets feel native and remain visually legible against the warm surface.

## Customer Flow

1. Read signed table URL parameters and show the table badge.
2. Browse categories with a moving underline and 150–300 ms list transitions.
3. Open customization only for items with modifier groups.
4. Use reusable option groups with one or more selections and live price updates.
5. Update a bottom cart pill and cart sheet with smart pairings.
6. Collect nickname, payment choice, table/PIN verification, and checkout consent.
7. Run server-side validation for Turnstile, geofence, signed table token, PIN, and pending-order limits.
8. Reveal the order number as a thermal printer-style receipt.
9. Show live status transitions and provide 9:16 story card export/share.

## Interactions

- Add button compresses to `0.92`, briefly shows a checkmark, and settles.
- Cart pill springs into view and item counts animate vertically.
- Modifier sheet supports drag-to-dismiss and layout-highlighted option pills.
- Category changes reveal a restrained upward list settle.
- Place-order button morphs to a spinner, then a drawn checkmark.
- Receipt content slides down as a thermal print reveal.
- Status dot pulses only for the current active stage.
- Story preview scales in and supports minimal receipt, bold mono, and photo watermark templates.

## Data Model

Core tables:

- `settings`
- `categories`
- `menu_items`
- `modifier_groups`
- `modifier_options`
- `item_modifiers`
- `orders`
- `order_items`

Supporting order data stores per-line selected modifiers as JSON or normalized line-modifier rows. The implementation should preserve modifier names and prices at order time so later menu edits do not change old receipts.

Recommended category, item, and station fields remain generic:

- Category: `name`, `slug`, `sort_order`, `is_active`
- Menu item: `name`, `description`, `price`, `image_url`, `category_id`, `station`, `is_available`, `sort_order`
- Modifier group: `name`, `selection_type`, `is_required`, `sort_order`
- Modifier option: `name`, `price_delta`
- Orders: `table_number`, `daily_pin_verified`, `payment_method`, `approval_state`, `status`, `device_id`, `gps_lat`, `gps_lng`, `nickname`, `total`
- Order items: `menu_item_id`, `quantity`, `unit_price`, `selected_modifiers`, `station`, `status`

## Security and Validation

Order insertion is not allowed directly from an anonymous browser as a sufficient trust boundary.

A Supabase Edge Function verifies:

- Turnstile token.
- Signed table URL token.
- Optional daily counter PIN.
- GPS distance against admin-configurable coordinates and radius.
- Max two pending or active orders per device in the configured 15-minute window.
- Current item availability and menu prices.
- Modifier validity and exact server-calculated total.

Anonymous users receive read access only to active categories, available menu items, public modifier groups/options, and public settings needed by checkout. Customers may read only their own order after receipt using an opaque order token, not a guessable sequence or account ownership assumption.

Staff/admin routes use Supabase Auth and app authorization metadata. Role checks must use server-controlled app claims, not editable user metadata.

RLS and explicit grants are required on every exposed table. Public policies are narrowly scoped; order writes should be routed through the Edge Function with server-only credentials.

## Routes

- `/` customer menu
- `/order/[id]` customer status and story sharing
- `/kds` staff KDS
- `/admin` protected administration

The first interactive pass implements the customer route with deterministic sample data and local UI state. It should clearly separate local demo behavior from server-backed production hooks.

## Prototype Scope

First pass includes:

- Responsive top bar and category tabs
- Multi-category sample menu
- Item customization bottom sheet
- Local cart and smart pairings
- Checkout/verification UI
- Thermal receipt animation
- Live status screen
- Swipeable story-card preview
- Download/share behavior with a browser fallback
- SQL schema and migration-ready Supabase structure

Implementation deliberately uses local sample data until Supabase project credentials are supplied.
