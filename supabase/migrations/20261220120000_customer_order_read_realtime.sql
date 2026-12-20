grant select on table public.orders to anon, authenticated;
grant select on table public.order_items to anon, authenticated;

create policy "Public can read orders"
on public.orders for select
to anon, authenticated
using (true);

create policy "Public can read order items"
on public.order_items for select
to anon, authenticated
using (true);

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
  end;
end $$;
