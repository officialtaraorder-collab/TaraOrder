-- Staff and admin authorization is derived exclusively from the server-owned JWT
-- app_metadata claim. Customer and browser metadata never authorize database operations.

drop policy if exists "Public can read orders" on public.orders;
drop policy if exists "Public can read order items" on public.order_items;
drop policy if exists "Staff can read orders" on public.orders;
drop policy if exists "Staff can read order items" on public.order_items;

revoke all on table public.orders from anon, authenticated, public;
revoke all on table public.order_items from anon, authenticated, public;
grant select on table public.orders, public.order_items to authenticated;

create policy "Staff can read orders"
  on public.orders
  for select
  to authenticated
  using (
    coalesce(auth.jwt()->'app_metadata'->>'role', '') in ('staff', 'admin')
  );

create policy "Staff can read order items"
  on public.order_items
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.orders
      where orders.id = order_items.order_id
        and coalesce(auth.jwt()->'app_metadata'->>'role', '') in ('staff', 'admin')
    )
  );

create or replace function public.transition_order_status(
  order_id uuid,
  next_status text
)
returns public.orders
language plpgsql
security definer
set search_path = public
as $$
declare
  target public.orders%rowtype;
  resolved_status text;
begin
  if coalesce(auth.jwt()->'app_metadata'->>'role', '') not in ('staff', 'admin') then
    raise exception 'staff role required' using errcode = '42501';
  end;

  resolved_status := case next_status
    when 'approve' then 'approved'
    when 'preparing' then 'preparing'
    when 'ready' then 'ready'
    when 'done' then 'completed'
    else null
  end;
  if resolved_status is null then
    raise exception 'invalid order status transition' using errcode = '22023';
  end;

  select * into target
  from public.orders
  where public.orders.id = transition_order_status.order_id
  for update;
  if target.id is null then
    raise exception 'order not found' using errcode = 'P0002';
  end;

  update public.orders
  set status = resolved_status,
      updated_at = now()
  where public.orders.id = transition_order_status.order_id
  returning * into target;
  return target;
end;
$$;

create or replace function public.admin_upsert_category(
  p_id uuid,
  p_name text,
  p_slug text,
  p_sort_order integer,
  p_is_active boolean
)
returns public.categories
language plpgsql
security definer
set search_path = public
as $$
declare
  target public.categories%rowtype;
begin
  if coalesce(auth.jwt()->'app_metadata'->>'role', '') <> 'admin' then
    raise exception 'admin role required' using errcode = '42501';
  end;
  if btrim(p_name) = '' or btrim(p_slug) = '' or p_sort_order is null or p_sort_order < 0 then
    raise exception 'invalid category' using errcode = '22023';
  end;
  insert into public.categories (id, name, slug, sort_order, is_active, updated_at)
  values (coalesce(p_id, gen_random_uuid()), btrim(p_name), lower(btrim(p_slug)),
          p_sort_order, coalesce(p_is_active, true), now())
  on conflict (id) do update set
    name = excluded.name,
    slug = excluded.slug,
    sort_order = excluded.sort_order,
    is_active = excluded.is_active,
    updated_at = now()
  returning * into target;
  return target;
end;
$$;

create or replace function public.admin_upsert_menu_item(
  p_id uuid,
  p_category_id uuid,
  p_name text,
  p_description text,
  p_image_url text,
  p_price_cents bigint,
  p_station text,
  p_is_active boolean,
  p_sort_order integer
)
returns public.menu_items
language plpgsql
security definer
set search_path = public
as $$
declare
  target public.menu_items%rowtype;
begin
  if coalesce(auth.jwt()->'app_metadata'->>'role', '') <> 'admin' then
    raise exception 'admin role required' using errcode = '42501';
  end;
  if p_category_id is null or btrim(p_name) = '' or p_price_cents is null
     or p_price_cents < 0 or p_sort_order is null or p_sort_order < 0
     or p_station not in ('kitchen', 'bar', 'both') then
    raise exception 'invalid menu item' using errcode = '22023';
  end;
  insert into public.menu_items (
    id, category_id, name, description, image_url, price_cents, station, is_active, sort_order, updated_at
  )
  values (
    coalesce(p_id, gen_random_uuid()), p_category_id, btrim(p_name),
    coalesce(p_description, ''), p_image_url, p_price_cents, p_station,
    coalesce(p_is_active, true), p_sort_order, now()
  )
  on conflict (id) do update set
    category_id = excluded.category_id,
    name = excluded.name,
    description = excluded.description,
    image_url = excluded.image_url,
    price_cents = excluded.price_cents,
    station = excluded.station,
    is_active = excluded.is_active,
    sort_order = excluded.sort_order,
    updated_at = now()
  returning * into target;
  return target;
end;
$$;

create or replace function public.admin_save_settings(p_settings jsonb)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if coalesce(auth.jwt()->'app_metadata'->>'role', '') <> 'admin' then
    raise exception 'admin role required' using errcode = '42501';
  end;
  if p_settings is null or jsonb_typeof(p_settings) <> 'object' then
    raise exception 'settings payload is required' using errcode = '22023';
  end;
  insert into public.settings (key, value, updated_at)
  select key, value, now()
  from jsonb_each(p_settings)
  on conflict (key) do update set value = excluded.value, updated_at = now();
end;
$$;

revoke all on function public.transition_order_status(uuid, text) from public, anon;
revoke all on function public.admin_upsert_category(uuid, text, text, integer, boolean) from public, anon;
revoke all on function public.admin_upsert_menu_item(uuid, uuid, text, text, text, bigint, text, boolean, integer) from public, anon;
revoke all on function public.admin_save_settings(jsonb) from public, anon;

grant execute on function public.transition_order_status(uuid, text) to authenticated;
grant execute on function public.admin_upsert_category(uuid, text, text, integer, boolean) to authenticated;
grant execute on function public.admin_upsert_menu_item(uuid, uuid, text, text, text, bigint, text, boolean, integer) to authenticated;
grant execute on function public.admin_save_settings(jsonb) to authenticated;

-- Realtime is only for staff-authorized order state. Customer reads use the
-- customer-order Edge Function; order_items are not published.
do $$
begin
  if exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'order_items'
  ) then
    alter publication supabase_realtime drop table public.order_items;
  end if;
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'orders'
  ) then
    alter publication supabase_realtime add table public.orders;
  end if;
end $$;
