alter table public.modifier_groups
  drop constraint if exists modifier_groups_max_selections_check;

update public.modifier_groups
set min_selections = least(
      min_selections,
      case selection_type when 'single' then 1 else 99 end
    ),
    max_selections = case selection_type
      when 'single' then 1
      when 'multiple' then 99
    end;

alter table public.modifier_groups
  add constraint modifier_groups_selection_limits_check
  check (
    max_selections >= min_selections
    and (
      (selection_type = 'single' and max_selections = 1)
      or (selection_type = 'multiple' and max_selections = 99)
    )
  );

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
set search_path = ''
as $$
declare
  target public.modifier_groups%rowtype;
begin
  if coalesce(auth.jwt()->'app_metadata'->>'role', '') <> 'admin' then
    raise exception 'admin role required' using errcode = '42501';
  end if;
  if nullif(btrim(p_name), '') is null
      or p_selection_type is null
      or p_selection_type not in ('single', 'multiple') then
    raise exception 'invalid modifier group' using errcode = '22023';
  end if;
  if p_sort_order is null or p_sort_order < 0 then
    raise exception 'invalid modifier sort order' using errcode = '22023';
  end if;

  insert into public.modifier_groups as existing (
    id,
    name,
    selection_type,
    is_required,
    min_selections,
    max_selections,
    is_active,
    sort_order
  )
  values (
    coalesce(p_id, gen_random_uuid()),
    btrim(p_name),
    p_selection_type,
    coalesce(p_is_required, false),
    0,
    case p_selection_type
      when 'single' then 1
      when 'multiple' then 99
    end,
    coalesce(p_is_active, true),
    p_sort_order
  )
  on conflict (id) do update set
    name = excluded.name,
    selection_type = excluded.selection_type,
    is_required = excluded.is_required,
    min_selections = least(existing.min_selections, excluded.max_selections),
    max_selections = excluded.max_selections,
    is_active = excluded.is_active,
    sort_order = excluded.sort_order
  returning * into target;
  return target;
end;
$$;