create function app_private.can_use_recipe(target uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.recipes r
    where r.id = target
      and (r.owner_household_id is null or app_private.is_household_member(r.owner_household_id))
  );
$$;

create function app_private.meal_belongs_to(target uuid, household uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.planned_meals m where m.id = target and m.household_id = household
  );
$$;

revoke all on function app_private.can_use_recipe(uuid) from public;
revoke all on function app_private.meal_belongs_to(uuid, uuid) from public;
grant execute on function app_private.can_use_recipe(uuid) to authenticated;
grant execute on function app_private.meal_belongs_to(uuid, uuid) to authenticated;

create policy planned_meals_visible_pointers on public.planned_meals
  as restrictive
  for all to authenticated
  using (true)
  with check (
    (recipe_id is null or app_private.can_use_recipe(recipe_id))
    and (leftover_of is null or app_private.meal_belongs_to(leftover_of, household_id))
  );

create policy household_recipes_visible_recipe on public.household_recipes
  as restrictive
  for all to authenticated
  using (true)
  with check (app_private.can_use_recipe(recipe_id));

create policy recipes_visible_origin on public.recipes
  as restrictive
  for all to authenticated
  using (true)
  with check (copied_from is null or app_private.can_use_recipe(copied_from));
