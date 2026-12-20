drop policy if exists "Staff can read orders" on public.orders;
drop policy if exists "Staff can read order items" on public.order_items;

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
    coalesce(auth.jwt()->'app_metadata'->>'role', '') in ('staff', 'admin')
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
    raise exception 'staff role required'
      using errcode = '42501';
  end;

  resolved_status := case next_status
    when 'approve' then 'approved'
    when 'preparing' then 'preparing'
    when 'ready' then 'ready'
    when 'done' then 'completed'
    else null
  end;

  if resolved_status is null then
    raise exception 'invalid next status'
      using errcode = '22023';
  end;

  select * into target
  from public.orders
  where id = order_id
  for update;

  if target.id is null then
    raise exception 'order not found'
      using errcode = 'P0002';
  end;

  if next_status = 'approve' and target.status <> 'pending'
    or next_status = 'preparing' and target.status <> 'approved'
    or next_status = 'ready' and target.status <> 'preparing'
    or next_status = 'done' and target.status <> 'ready'
  then
    raise exception 'invalid order status transition'
      using errcode = '22023';
  end;

  update public.orders
  set status = resolved_status,
      updated_at = now()
  where id = order_id
  returning * into target;

  return target;
end;
$$;

revoke all on function public.transition_order_status(uuid, text) from public;
revoke all on function public.transition_order_status(uuid, text) from anon;
grant execute on function public.transition_order_status(uuid, text) to authenticated;

do $$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'orders'
  ) then
    alter publication supabase_realtime add table public.orders;
  end if;

  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'order_items'
  ) then
    alter publication supabase_realtime add table public.order_items;
  end if;
end $$;
