create or replace function public.admin_save_settings(p_settings jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  cafe_lat double precision;
  cafe_lng double precision;
  radius integer;
  accent text;
  pin_hash text;
  geofence_enabled boolean;
begin
  if coalesce(auth.jwt()->'app_metadata'->>'role', '') <> 'admin' then
    raise exception 'admin role required' using errcode = '42501';
  end if;
  if p_settings is null or jsonb_typeof(p_settings) <> 'object' then
    raise exception 'settings payload is required' using errcode = '22023';
  end if;
  if not (p_settings ? 'geofence_enabled')
      or jsonb_typeof(p_settings->'geofence_enabled') is distinct from 'boolean' then
    raise exception 'geofence_enabled must be a boolean' using errcode = '22023';
  end if;
  geofence_enabled := (p_settings->>'geofence_enabled')::boolean;

  if p_settings ? 'cafe_lat' and p_settings->'cafe_lat' <> 'null'::jsonb then
    if jsonb_typeof(p_settings->'cafe_lat') is distinct from 'number' then
      raise exception 'cafe latitude must be a number' using errcode = '22023';
    end if;
    cafe_lat := (p_settings->>'cafe_lat')::double precision;
    if cafe_lat < -90 or cafe_lat > 90 then
      raise exception 'invalid cafe latitude' using errcode = '22023';
    end if;
  end if;
  if p_settings ? 'cafe_lng' and p_settings->'cafe_lng' <> 'null'::jsonb then
    if jsonb_typeof(p_settings->'cafe_lng') is distinct from 'number' then
      raise exception 'cafe longitude must be a number' using errcode = '22023';
    end if;
    cafe_lng := (p_settings->>'cafe_lng')::double precision;
    if cafe_lng < -180 or cafe_lng > 180 then
      raise exception 'invalid cafe longitude' using errcode = '22023';
    end if;
  end if;
  if p_settings ? 'geofence_radius_meters' and p_settings->'geofence_radius_meters' <> 'null'::jsonb then
    if jsonb_typeof(p_settings->'geofence_radius_meters') is distinct from 'number' then
      raise exception 'geofence radius must be a number' using errcode = '22023';
    end if;
    if trunc((p_settings->>'geofence_radius_meters')::numeric) <>
        (p_settings->>'geofence_radius_meters')::numeric
        or (p_settings->>'geofence_radius_meters')::numeric < 1
        or (p_settings->>'geofence_radius_meters')::numeric > 2147483647 then
      raise exception 'invalid geofence radius' using errcode = '22023';
    end if;
    radius := (p_settings->>'geofence_radius_meters')::integer;
  end if;
  if (geofence_enabled or cafe_lat is not null or cafe_lng is not null or radius is not null) and (
    cafe_lat is null or cafe_lng is null or radius is null
  ) then
    raise exception 'geofence coordinates and radius are required' using errcode = '22023';
  end if;
  if p_settings ? 'theme' then
    accent := p_settings->'theme'->>'accent';
    if accent is not null and accent !~ '^#[0-9a-fA-F]{6}$' then
      raise exception 'invalid accent color' using errcode = '22023';
    end if;
  end if;
  if p_settings ? 'daily_pin_hash' then
    pin_hash := p_settings->>'daily_pin_hash';
    if pin_hash !~ '^[0-9a-f]{64}$' then
      raise exception 'invalid daily PIN hash' using errcode = '22023';
    end if;
  end if;

  insert into public.settings (key, value, updated_at)
  select key, value, now()
  from jsonb_each(p_settings)
  on conflict (key) do update set value = excluded.value, updated_at = now();
end;
$$;

create or replace function public.admin_sales_summary(p_day date)
returns table(order_count bigint, sales_cents bigint)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if coalesce(auth.jwt()->'app_metadata'->>'role', '') <> 'admin' then
    raise exception 'admin role required' using errcode = '42501';
  end if;
  if p_day is null then
    raise exception 'sales day is required' using errcode = '22023';
  end if;
  return query
  select
    count(*)::bigint,
    coalesce(sum(orders.total_cents), 0)::bigint
  from public.orders
  where orders.status in ('completed', 'approved')
    and orders.created_at >= p_day::timestamptz
    and orders.created_at < (p_day + 1)::timestamptz;
end;
$$;

create or replace function public.admin_delete_category(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if coalesce(auth.jwt()->'app_metadata'->>'role', '') <> 'admin' then
    raise exception 'admin role required' using errcode = '42501';
  end if;
  if p_id is null then
    raise exception 'category id is required' using errcode = '22023';
  end if;
  if exists (select 1 from public.menu_items where category_id = p_id) then
    raise exception 'category still contains menu items' using errcode = '23503';
  end if;
  delete from public.categories where id = p_id;
  if not found then
    raise exception 'category not found' using errcode = 'P0002';
  end if;
end;
$$;

create or replace function public.admin_delete_menu_item(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if coalesce(auth.jwt()->'app_metadata'->>'role', '') <> 'admin' then
    raise exception 'admin role required' using errcode = '42501';
  end if;
  if p_id is null then
    raise exception 'menu item id is required' using errcode = '22023';
  end if;
  delete from public.menu_items where id = p_id;
  if not found then
    raise exception 'menu item not found' using errcode = 'P0002';
  end if;
end;
$$;

create or replace function public.admin_delete_modifier_group(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if coalesce(auth.jwt()->'app_metadata'->>'role', '') <> 'admin' then
    raise exception 'admin role required' using errcode = '42501';
  end if;
  if p_id is null then
    raise exception 'modifier group id is required' using errcode = '22023';
  end if;
  delete from public.modifier_groups where id = p_id;
  if not found then
    raise exception 'modifier group not found' using errcode = 'P0002';
  end if;
end;
$$;

create or replace function public.admin_upsert_modifier_option(
  p_id uuid,
  p_group_id uuid,
  p_name text,
  p_price_delta_cents bigint,
  p_is_available boolean,
  p_sort_order integer
)
returns public.modifier_options
language plpgsql
security definer
set search_path = ''
as $$
declare
  target public.modifier_options%rowtype;
begin
  if coalesce(auth.jwt()->'app_metadata'->>'role', '') <> 'admin' then
    raise exception 'admin role required' using errcode = '42501';
  end if;
  if p_group_id is null or nullif(btrim(p_name), '') is null then
    raise exception 'modifier group and option name are required' using errcode = '22023';
  end if;
  if p_price_delta_cents is null or p_price_delta_cents < 0
      or p_sort_order is null or p_sort_order < 0 then
    raise exception 'invalid modifier option cents or sort order' using errcode = '22023';
  end if;
  if p_is_available is null then
    raise exception 'modifier availability is required' using errcode = '22023';
  end if;
  if not exists (select 1 from public.modifier_groups where id = p_group_id) then
    raise exception 'modifier group not found' using errcode = '23503';
  end if;

  insert into public.modifier_options (
    id, group_id, name, price_delta_cents, is_available, sort_order
  )
  values (
    coalesce(p_id, gen_random_uuid()), p_group_id, btrim(p_name),
    p_price_delta_cents, p_is_available, p_sort_order
  )
  on conflict (id) do update set
    group_id = excluded.group_id,
    name = excluded.name,
    price_delta_cents = excluded.price_delta_cents,
    is_available = excluded.is_available,
    sort_order = excluded.sort_order
  returning * into target;
  return target;
end;
$$;

create or replace function public.admin_delete_modifier_option(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if coalesce(auth.jwt()->'app_metadata'->>'role', '') <> 'admin' then
    raise exception 'admin role required' using errcode = '42501';
  end if;
  if p_id is null then
    raise exception 'modifier option id is required' using errcode = '22023';
  end if;
  delete from public.modifier_options where id = p_id;
  if not found then
    raise exception 'modifier option not found' using errcode = 'P0002';
  end if;
end;
$$;

create or replace function public.admin_attach_modifier_group_to_item(
  p_item_id uuid,
  p_group_id uuid,
  p_sort_order integer
)
returns public.item_modifiers
language plpgsql
security definer
set search_path = ''
as $$
declare
  target public.item_modifiers%rowtype;
begin
  if coalesce(auth.jwt()->'app_metadata'->>'role', '') <> 'admin' then
    raise exception 'admin role required' using errcode = '42501';
  end if;
  if p_item_id is null or p_group_id is null then
    raise exception 'menu item and modifier group are required' using errcode = '22023';
  end if;
  if p_sort_order is null or p_sort_order < 0 then
    raise exception 'invalid item modifier sort order' using errcode = '22023';
  end if;
  if not exists (select 1 from public.menu_items where id = p_item_id) then
    raise exception 'menu item not found' using errcode = '23503';
  end if;
  if not exists (select 1 from public.modifier_groups where id = p_group_id) then
    raise exception 'modifier group not found' using errcode = '23503';
  end if;

  insert into public.item_modifiers (item_id, group_id, sort_order)
  values (p_item_id, p_group_id, p_sort_order)
  on conflict (item_id, group_id) do update set sort_order = excluded.sort_order
  returning * into target;
  return target;
end;
$$;

create or replace function public.admin_detach_modifier_group_from_item(
  p_item_id uuid,
  p_group_id uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if coalesce(auth.jwt()->'app_metadata'->>'role', '') <> 'admin' then
    raise exception 'admin role required' using errcode = '42501';
  end if;
  if p_item_id is null or p_group_id is null then
    raise exception 'menu item and modifier group are required' using errcode = '22023';
  end if;
  delete from public.item_modifiers
  where item_id = p_item_id and group_id = p_group_id;
  if not found then
    raise exception 'modifier group is not attached to this item' using errcode = 'P0002';
  end if;
end;
$$;

revoke all on function public.admin_save_settings(jsonb) from public, anon;
revoke all on function public.admin_sales_summary(date) from public, anon;
revoke all on function public.admin_delete_category(uuid) from public, anon;
revoke all on function public.admin_delete_menu_item(uuid) from public, anon;
revoke all on function public.admin_delete_modifier_group(uuid) from public, anon;
revoke all on function public.admin_upsert_modifier_option(uuid, uuid, text, bigint, boolean, integer) from public, anon;
revoke all on function public.admin_delete_modifier_option(uuid) from public, anon;
revoke all on function public.admin_attach_modifier_group_to_item(uuid, uuid, integer) from public, anon;
revoke all on function public.admin_detach_modifier_group_from_item(uuid, uuid) from public, anon;
grant execute on function public.admin_save_settings(jsonb) to authenticated;
grant execute on function public.admin_sales_summary(date) to authenticated;
grant execute on function public.admin_delete_category(uuid) to authenticated;
grant execute on function public.admin_delete_menu_item(uuid) to authenticated;
grant execute on function public.admin_delete_modifier_group(uuid) to authenticated;
grant execute on function public.admin_upsert_modifier_option(uuid, uuid, text, bigint, boolean, integer) to authenticated;
grant execute on function public.admin_delete_modifier_option(uuid) to authenticated;
grant execute on function public.admin_attach_modifier_group_to_item(uuid, uuid, integer) to authenticated;
grant execute on function public.admin_detach_modifier_group_from_item(uuid, uuid) to authenticated;

drop policy if exists "Admins can read all item modifiers" on public.item_modifiers;
create policy "Admins can read all item modifiers"
on public.item_modifiers for select to authenticated
using (coalesce(auth.jwt()->'app_metadata'->>'role', '') = 'admin');