create function app_private.is_household_member(target uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.household_users hu
    where hu.user_id = (select auth.uid())
      and hu.household_id = target
  );
$$;

revoke all on function app_private.is_household_member(uuid) from public;
grant usage on schema app_private to authenticated;
grant execute on function app_private.is_household_member(uuid) to authenticated;

create function public.ensure_household()
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := (select auth.uid());
  found_household_id uuid;
begin
  if current_user_id is null then
    raise exception 'not signed in' using errcode = '28000';
  end if;

  select hu.household_id into found_household_id
  from public.household_users hu
  where hu.user_id = current_user_id;

  if found_household_id is not null then
    return found_household_id;
  end if;

  insert into public.households (name) values ('Our family')
  returning id into found_household_id;

  insert into public.household_users (user_id, household_id, role)
  values (current_user_id, found_household_id, 'owner');

  insert into public.dinner_settings (household_id, weekday, mode, max_minutes)
  select found_household_id, d, 'cook', case when d <= 5 then 30 else 60 end
  from generate_series(1, 7) as d;

  return found_household_id;
end;
$$;

revoke all on function public.ensure_household() from public, anon;
grant execute on function public.ensure_household() to authenticated;

revoke all on all tables in schema public from anon, authenticated;
alter default privileges in schema public revoke all on tables from anon, authenticated;

do $$
declare
  t text;
begin
  for t in
    select tablename from pg_tables where schemaname = 'public'
  loop
    execute format('alter table public.%I enable row level security', t);
  end loop;

  foreach t in array array[
    'dinner_settings', 'members', 'dietary_rules', 'calendar_events', 'pantry_items',
    'household_recipes', 'weekly_plans', 'planned_meals', 'shopping_items', 'prep_tasks',
    'meal_ratings'
  ]
  loop
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format(
      'create policy household_members_all on public.%I for all to authenticated '
      || 'using ((select app_private.is_household_member(household_id))) '
      || 'with check ((select app_private.is_household_member(household_id)))',
      t
    );
  end loop;
end;
$$;

grant select, update on public.households to authenticated;
create policy households_select on public.households
  for select to authenticated
  using ((select app_private.is_household_member(id)));
create policy households_update on public.households
  for update to authenticated
  using ((select app_private.is_household_member(id)))
  with check ((select app_private.is_household_member(id)));

grant select on public.household_users to authenticated;
create policy household_users_select on public.household_users
  for select to authenticated
  using (user_id = (select auth.uid()));

grant select on public.reviews to authenticated;
create policy reviews_select on public.reviews
  for select to authenticated
  using ((select app_private.is_household_member(household_id)));

grant select on public.ingredients to authenticated;
create policy ingredients_select on public.ingredients
  for select to authenticated
  using (true);

grant select, insert, update, delete on public.recipes to authenticated;
create policy recipes_select on public.recipes
  for select to authenticated
  using (owner_household_id is null or (select app_private.is_household_member(owner_household_id)));
create policy recipes_insert on public.recipes
  for insert to authenticated
  with check (owner_household_id is not null and (select app_private.is_household_member(owner_household_id)));
create policy recipes_update on public.recipes
  for update to authenticated
  using (owner_household_id is not null and (select app_private.is_household_member(owner_household_id)))
  with check (owner_household_id is not null and (select app_private.is_household_member(owner_household_id)));
create policy recipes_delete on public.recipes
  for delete to authenticated
  using (owner_household_id is not null and (select app_private.is_household_member(owner_household_id)));

grant select, insert, update, delete on public.recipe_ingredients to authenticated;
create policy recipe_ingredients_select on public.recipe_ingredients
  for select to authenticated
  using (exists (select 1 from public.recipes r where r.id = recipe_id));
create policy recipe_ingredients_insert on public.recipe_ingredients
  for insert to authenticated
  with check (
    exists (
      select 1 from public.recipes r
      where r.id = recipe_id
        and r.owner_household_id is not null
        and app_private.is_household_member(r.owner_household_id)
    )
  );
create policy recipe_ingredients_update on public.recipe_ingredients
  for update to authenticated
  using (
    exists (
      select 1 from public.recipes r
      where r.id = recipe_id
        and r.owner_household_id is not null
        and app_private.is_household_member(r.owner_household_id)
    )
  )
  with check (
    exists (
      select 1 from public.recipes r
      where r.id = recipe_id
        and r.owner_household_id is not null
        and app_private.is_household_member(r.owner_household_id)
    )
  );
create policy recipe_ingredients_delete on public.recipe_ingredients
  for delete to authenticated
  using (
    exists (
      select 1 from public.recipes r
      where r.id = recipe_id
        and r.owner_household_id is not null
        and app_private.is_household_member(r.owner_household_id)
    )
  );

grant all on all tables in schema public to service_role;
