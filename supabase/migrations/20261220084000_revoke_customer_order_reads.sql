drop policy if exists "Public can read orders" on public.orders;
drop policy if exists "Public can read order items" on public.order_items;

revoke select on table public.orders from anon, authenticated;
revoke select on table public.orders from public;
revoke select on table public.order_items from anon, authenticated;
revoke select on table public.order_items from public;
