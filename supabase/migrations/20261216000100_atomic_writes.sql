create function public.save_check_in_state(target_household uuid, week_start date, away jsonb, first_ids uuid[])
returns void
language sql
security invoker
set search_path = ''
as $$
  delete from public.calendar_events e
  where e.household_id = target_household
    and e.kind = 'away'
    and e.date between week_start and week_start + 6;

  insert into public.calendar_events (household_id, member_id, date, kind)
  select target_household, (entry ->> 'member_id')::uuid, (entry ->> 'date')::date, 'away'
  from jsonb_array_elements(away) as entry;

  update public.pantry_items p
  set use_first = (p.id = any (first_ids))
  where p.household_id = target_household
    and p.use_first is distinct from (p.id = any (first_ids));
$$;

create function public.copy_recipe(source_recipe uuid, target_household uuid)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  new_id uuid;
begin
  insert into public.recipes (
    owner_household_id, copied_from, title, meal_type, cuisine, main_protein, prep_min, cook_min,
    servings, cost, equipment, tags, method, prep_steps, source
  )
  select
    target_household, r.id, r.title, r.meal_type, r.cuisine, r.main_protein, r.prep_min, r.cook_min,
    r.servings, r.cost, r.equipment, r.tags, r.method, r.prep_steps, 'family'
  from public.recipes r
  where r.id = source_recipe
  returning id into new_id;

  if new_id is null then
    return null;
  end if;

  insert into public.recipe_ingredients (recipe_id, ingredient_id, role, qty, unit, display, position)
  select new_id, ri.ingredient_id, ri.role, ri.qty, ri.unit, ri.display, ri.position
  from public.recipe_ingredients ri
  where ri.recipe_id = source_recipe;

  return new_id;
end;
$$;

revoke all on function public.save_check_in_state(uuid, date, jsonb, uuid[]) from public, anon;
revoke all on function public.copy_recipe(uuid, uuid) from public, anon;
grant execute on function public.save_check_in_state(uuid, date, jsonb, uuid[]) to authenticated, service_role;
grant execute on function public.copy_recipe(uuid, uuid) to authenticated, service_role;
