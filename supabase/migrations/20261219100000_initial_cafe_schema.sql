create extension if not exists "pgcrypto";

create table if not exists public.settings (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);

create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  sort_order integer not null default 0 check (sort_order >= 0),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.menu_items (
  id uuid primary key default gen_random_uuid(),
  category_id uuid not null references public.categories(id) on delete restrict,
  name text not null,
  description text not null default '',
  image_url text,
  price_cents bigint not null check (price_cents >= 0),
  station text not null check (station in ('kitchen', 'bar', 'both')),
  is_active boolean not null default true,
  sort_order integer not null default 0 check (sort_order >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.modifier_groups (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  selection_type text not null check (selection_type in ('single', 'multiple')),
  is_required boolean not null default false,
  min_selections integer not null default 0 check (min_selections >= 0),
  max_selections integer not null default 1
    check (max_selections >= min_selections),
  is_active boolean not null default true,
  sort_order integer not null default 0 check (sort_order >= 0)
);

create table if not exists public.modifier_options (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.modifier_groups(id) on delete cascade,
  name text not null,
  price_delta_cents bigint not null default 0 check (price_delta_cents >= 0),
  is_available boolean not null default true,
  sort_order integer not null default 0 check (sort_order >= 0)
);

create table if not exists public.item_modifiers (
  item_id uuid not null references public.menu_items(id) on delete cascade,
  group_id uuid not null references public.modifier_groups(id) on delete cascade,
  sort_order integer not null default 0 check (sort_order >= 0),
  primary key (item_id, group_id)
);

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  table_name text not null,
  signed_table_token_hash text not null,
  nickname varchar(15) not null check (char_length(nickname) between 1 and 15),
  payment_method text not null check (payment_method in ('cash', 'pay-first')),
  daily_pin_hash text,
  device_id text not null,
  gps_lat double precision,
  gps_lng double precision,
  turnstile_verified boolean not null default false,
  status text not null
    check (status in ('pending', 'approved', 'preparing', 'ready', 'completed', 'cancelled', 'received')),
  total_cents bigint not null check (total_cents >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  menu_item_id uuid not null references public.menu_items(id) on delete restrict,
  quantity integer not null check (quantity between 1 and 99),
  unit_price_cents bigint not null check (unit_price_cents >= 0),
  line_total_cents bigint not null
    check (
      line_total_cents >= 0
      and line_total_cents = unit_price_cents * quantity
    ),
  station text not null check (station in ('kitchen', 'bar', 'both')),
  selected_modifier_ids uuid[] not null default '{}'::uuid[],
  selected_modifiers jsonb not null default '[]'::jsonb
);

create index if not exists idx_categories_active_sort
  on public.categories(is_active, sort_order);
create index if not exists idx_menu_items_active_category
  on public.menu_items(category_id, is_active, sort_order);
create index if not exists idx_menu_items_station
  on public.menu_items(station, is_active);
create index if not exists idx_modifier_groups_active
  on public.modifier_groups(is_active, sort_order);
create index if not exists idx_modifier_options_active_group
  on public.modifier_options(group_id, is_available, sort_order);
create index if not exists idx_item_modifiers_item
  on public.item_modifiers(item_id, sort_order);
create index if not exists idx_orders_status_created
  on public.orders(status, created_at desc);
create index if not exists idx_orders_device_pending
  on public.orders(device_id, status, created_at desc)
  where status in ('pending', 'approved', 'preparing', 'ready');
create index if not exists idx_order_items_order
  on public.order_items(order_id);

create or replace function public.enforce_pending_order_device_limit()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
declare
  pending_limit integer := 2;
  pending_minutes integer := 15;
  pending_count integer;
  configured_value text;
  pending_minutes_value text;
begin
  perform pg_advisory_xact_lock(hashtextextended(coalesce(new.device_id, ''), 0));
  if new.status in ('pending', 'approved', 'preparing', 'ready') then
    select coalesce(value->>'value', trim(both '"' from value::text))
      into configured_value
      from public.settings
      where key = 'pending_device_limit';

    if configured_value is not null then
      begin
        pending_limit := configured_value::integer;
        if pending_limit < 1 then
          pending_limit := 2;
        end if;
      exception
        when invalid_text_representation or numeric_value_out_of_range then
        pending_limit := 2;
      end;
    end;

    select coalesce(value->>'value', trim(both '"' from value::text))
      into pending_minutes_value
      from public.settings
      where key = 'pending_device_minutes';

    if pending_minutes_value is not null then
      begin
        pending_minutes := pending_minutes_value::integer;
        if pending_minutes < 1 then
          pending_minutes := 15;
        end if;
      exception
        when invalid_text_representation or numeric_value_out_of_range then
        pending_minutes := 15;
      end;
    end;

    select count(*)
      into pending_count
      from public.orders
      where device_id = new.device_id
        and status in ('pending', 'approved', 'preparing', 'ready')
        and created_at >= now() - make_interval(mins => pending_minutes)
        and (tg_op = 'INSERT' or id <> new.id);

    if pending_count >= pending_limit then
      raise exception 'pending order device limit reached';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists enforce_pending_order_device_limit on public.orders;
create trigger enforce_pending_order_device_limit
before insert or update of device_id, status on public.orders
for each row execute function public.enforce_pending_order_device_limit();

create or replace function public.create_order_atomic(p_order jsonb, p_items jsonb)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  order_id uuid;
  item jsonb;
begin
  perform pg_advisory_xact_lock(
    hashtextextended(coalesce(p_order->>'device_id', ''), 0)
  );

  insert into public.orders (
    table_name,
    signed_table_token_hash,
    nickname,
    payment_method,
    daily_pin_hash,
    device_id,
    gps_lat,
    gps_lng,
    turnstile_verified,
    status,
    total_cents
  )
  values (
    p_order->>'table_name',
    p_order->>'signed_table_token_hash',
    p_order->>'nickname',
    p_order->>'payment_method',
    p_order->>'daily_pin_hash',
    p_order->>'device_id',
    nullif(p_order->>'gps_lat', '')::double precision,
    nullif(p_order->>'gps_lng', '')::double precision,
    coalesce((p_order->>'turnstile_verified')::boolean, false),
    coalesce(p_order->>'status', 'pending'),
    (p_order->>'total_cents')::bigint
  )
  returning id into order_id;

  for item in select * from jsonb_array_elements(p_items)
  loop
    insert into public.order_items (
      order_id,
      menu_item_id,
      quantity,
      unit_price_cents,
      line_total_cents,
      station,
      selected_modifier_ids,
      selected_modifiers
    )
    values (
      order_id,
      (item->>'menu_item_id')::uuid,
      (item->>'quantity')::integer,
      (item->>'unit_price_cents')::bigint,
      (item->>'line_total_cents')::bigint,
      item->>'station',
      coalesce(
        array(
          select jsonb_array_elements_text(item->'selected_modifier_ids')
        )::uuid[],
        '{}'::uuid[]
      ),
      coalesce(item->'selected_modifiers', '[]'::jsonb)
    );
  end loop;

  return order_id;
end;
$$;

alter table public.settings enable row level security;
alter table public.categories enable row level security;
alter table public.menu_items enable row level security;
alter table public.modifier_groups enable row level security;
alter table public.modifier_options enable row level security;
alter table public.item_modifiers enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;

create policy "Public can read checkout settings"
on public.settings for select
to anon, authenticated
using (
  key in (
    'cafe_name',
    'cafe_lat',
    'cafe_lng',
    'geofence_enabled',
    'geofence_radius_meters',
    'turnstile_site_key',
    'theme',
    'pending_device_limit',
    'pending_device_minutes'
  )
);

create policy "Public can read active categories"
on public.categories for select
to anon, authenticated
using (is_active = true);

create policy "Public can read active menu items"
on public.menu_items for select
to anon, authenticated
using (is_active = true);

create policy "Public can read active modifier groups"
on public.modifier_groups for select
to anon, authenticated
using (is_active = true);

create policy "Public can read available modifier options"
on public.modifier_options for select
to anon, authenticated
using (
  is_available = true
  and exists (
    select 1
    from public.modifier_groups groups
    where groups.id = modifier_options.group_id
      and groups.is_active = true
  )
);

create policy "Public can read active item modifiers"
on public.item_modifiers for select
to anon, authenticated
using (
  exists (
    select 1
    from public.menu_items items
    join public.modifier_groups groups on groups.id = item_modifiers.group_id
    where items.id = item_modifiers.item_id
      and items.is_active = true
      and groups.is_active = true
  )
);

revoke all on table public.settings from anon, authenticated;
revoke all on table public.categories from anon, authenticated;
revoke all on table public.menu_items from anon, authenticated;
revoke all on table public.modifier_groups from anon, authenticated;
revoke all on table public.modifier_options from anon, authenticated;
revoke all on table public.item_modifiers from anon, authenticated;
revoke all on table public.orders from anon, authenticated;
revoke all on table public.order_items from anon, authenticated;

grant select on table public.settings to anon, authenticated;
grant select on table public.categories to anon, authenticated;
grant select on table public.menu_items to anon, authenticated;
grant select on table public.modifier_groups to anon, authenticated;
grant select on table public.modifier_options to anon, authenticated;
grant select on table public.item_modifiers to anon, authenticated;

grant all on table public.settings to service_role;
grant all on table public.categories to service_role;
grant all on table public.menu_items to service_role;
grant all on table public.modifier_groups to service_role;
grant all on table public.modifier_options to service_role;
grant all on table public.item_modifiers to service_role;
grant all on table public.orders to service_role;
grant all on table public.order_items to service_role;

grant usage on schema public to anon, authenticated, service_role;

revoke execute on function public.create_order_atomic(jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.create_order_atomic(jsonb, jsonb) to service_role;
