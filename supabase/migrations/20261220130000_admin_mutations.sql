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
  if btrim(p_name) = '' or btrim(p_slug) = '' then
    raise exception 'category name and slug are required' using errcode = '22023';
  end;
  if p_sort_order is null or p_sort_order < 0 then
    raise exception 'invalid category sort order' using errcode = '22023';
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
  if p_category_id is null or btrim(p_name) = '' then
    raise exception 'menu item name and category are required' using errcode = '22023';
  end;
  if p_price_cents is null or p_price_cents < 0 or p_sort_order is null or p_sort_order < 0 then
    raise exception 'invalid menu item cents or sort order' using errcode = '22023';
  end;
  if p_station not in ('bar', 'kitchen', 'both') then
    raise exception 'invalid menu station' using errcode = '22023';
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

create or replace function public.admin_upsert_modifier_group(
  p_id uuid,
  p_name text,
  p_selection_type text,
  p_is_required boolean,
  p_sort_order integer,
  p_is_active boolean
)
returns public.modifier_groups
language plpgsql
security definer
set search_path = public
as $$
declare
  target public.modifier_groups%rowtype;
begin
  if coalesce(auth.jwt()->'app_metadata'->>'role', '') <> 'admin' then
    raise exception 'admin role required' using errcode = '42501';
  end;
  if btrim(p_name) = '' or p_selection_type not in ('single', 'multiple') then
    raise exception 'invalid modifier group' using errcode = '22023';
  end;
  if p_sort_order is null or p_sort_order < 0 then
    raise exception 'invalid modifier sort order' using errcode = '22023';
  end;

  insert into public.modifier_groups (
    id, name, selection_type, is_required, is_active, sort_order
  )
  values (
    coalesce(p_id, gen_random_uuid()), btrim(p_name), p_selection_type,
    coalesce(p_is_required, false), coalesce(p_is_active, true), p_sort_order
  )
  on conflict (id) do update set
    name = excluded.name,
    selection_type = excluded.selection_type,
    is_required = excluded.is_required,
    is_active = excluded.is_active,
    sort_order = excluded.sort_order
  returning * into target;
  return target;
end;
$$;

create or replace function public.admin_set_menu_item_availability(
  p_item_id uuid,
  p_is_available boolean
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
  if p_item_id is null or p_is_available is null then
    raise exception 'item and availability are required' using errcode = '22023';
  end;

  update public.menu_items
  set is_active = p_is_available,
      updated_at = now()
  where id = p_item_id
  returning * into target;
  if target.id is null then
    raise exception 'menu item not found' using errcode = 'P0002';
  end;
  return target;
end;
$$;

create or replace function public.admin_save_settings(p_settings jsonb)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  cafe_lat double precision;
  cafe_lng double precision;
  radius integer;
  accent text;
  pin_hash text;
begin
  if coalesce(auth.jwt()->'app_metadata'->>'role', '') <> 'admin' then
    raise exception 'admin role required' using errcode = '42501';
  end;
  if p_settings is null or jsonb_typeof(p_settings) <> 'object' then
    raise exception 'settings payload is required' using errcode = '22023';
  end;

  if p_settings ? 'cafe_lat' and p_settings->>'cafe_lat' not in ('', 'null') then
    cafe_lat := (p_settings->>'cafe_lat')::double precision;
    if cafe_lat < -90 or cafe_lat > 90 then raise exception 'invalid cafe latitude' using errcode = '22023'; end;
  end;
  if p_settings ? 'cafe_lng' and p_settings->>'cafe_lng' not in ('', 'null') then
    cafe_lng := (p_settings->>'cafe_lng')::double precision;
    if cafe_lng < -180 or cafe_lng > 180 then raise exception 'invalid cafe longitude' using errcode = '22023'; end;
  end;
  if p_settings ? 'geofence_radius_meters' and p_settings->>'geofence_radius_meters' not in ('', 'null') then
    radius := (p_settings->>'geofence_radius_meters')::integer;
    if radius <= 0 then raise exception 'invalid geofence radius' using errcode = '22023'; end;
  end;
  if p_settings ? 'theme' then
    accent := p_settings->'theme'->>'accent';
    if accent is not null and accent !~ '^#[0-9a-fA-F]{6}$' then
      raise exception 'invalid accent color' using errcode = '22023';
    end;
  end;
  if p_settings ? 'daily_pin_hash' then
    pin_hash := p_settings->>'daily_pin_hash';
    if pin_hash !~ '^[0-9a-f]{64}$' then
      raise exception 'invalid daily PIN hash' using errcode = '22023';
    end;
  end;

  insert into public.settings (key, value, updated_at)
  select key, value, now()
  from jsonb_each(p_settings)
  on conflict (key) do update set value = excluded.value, updated_at = now();
end;
$$;

create or replace function public.admin_sales_summary(p_day date)
returns table(order_count bigint, sales_cents bigint)
language sql
stable
security definer
set search_path = public
as $$
  select
    count(*)::bigint,
    coalesce(sum(total_cents), 0)::bigint
  from public.orders
  where status in ('completed', 'approved')
    and created_at >= p_day::timestamptz
    and created_at < (p_day + 1)::timestamptz;
$$;

revoke all on function public.admin_upsert_category(uuid, text, text, integer, boolean) from public, anon;
revoke all on function public.admin_upsert_menu_item(uuid, uuid, text, text, text, bigint, text, boolean, integer) from public, anon;
revoke all on function public.admin_upsert_modifier_group(uuid, text, text, boolean, integer, boolean) from public, anon;
revoke all on function public.admin_set_menu_item_availability(uuid, boolean) from public, anon;
revoke all on function public.admin_save_settings(jsonb) from public, anon;
revoke all on function public.admin_sales_summary(date) from public, anon;
grant execute on function public.admin_upsert_category(uuid, text, text, integer, boolean) to authenticated;
grant execute on function public.admin_upsert_menu_item(uuid, uuid, text, text, text, bigint, text, boolean, integer) to authenticated;
grant execute on function public.admin_upsert_modifier_group(uuid, text, text, boolean, integer, boolean) to authenticated;
grant execute on function public.admin_set_menu_item_availability(uuid, boolean) to authenticated;
grant execute on function public.admin_save_settings(jsonb) to authenticated;
grant execute on function public.admin_sales_summary(date) to authenticated;

drop policy if exists "Admins can read all categories" on public.categories;
create policy "Admins can read all categories" on public.categories for select to authenticated
using (coalesce(auth.jwt()->'app_metadata'->>'role', '') = 'admin');
drop policy if exists "Admins can read all menu items" on public.menu_items;
create policy "Admins can read all menu items" on public.menu_items for select to authenticated
using (coalesce(auth.jwt()->'app_metadata'->>'role', '') = 'admin');
drop policy if exists "Admins can read all modifier groups" on public.modifier_groups;
create policy "Admins can read all modifier groups" on public.modifier_groups for select to authenticated
using (coalesce(auth.jwt()->'app_metadata'->>'role', '') = 'admin');
drop policy if exists "Admins can read all modifier options" on public.modifier_options;
create policy "Admins can read all modifier options" on public.modifier_options for select to authenticated
using (coalesce(auth.jwt()->'app_metadata'->>'role', '') = 'admin');
