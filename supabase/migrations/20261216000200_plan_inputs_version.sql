alter table public.households add column plan_inputs_version bigint not null default 0;

create function app_private.bump_plan_inputs()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  changed uuid[];
begin
  if tg_table_name = 'recipes' then
    changed := array[
      case when tg_op <> 'INSERT' then old.owner_household_id end,
      case when tg_op <> 'DELETE' then new.owner_household_id end
    ];
  elsif tg_table_name = 'recipe_ingredients' then
    select array_agg(r.owner_household_id) into changed
    from public.recipes r
    where r.id in (
      case when tg_op <> 'INSERT' then old.recipe_id end,
      case when tg_op <> 'DELETE' then new.recipe_id end
    );
  else
    changed := array[
      case when tg_op <> 'INSERT' then old.household_id end,
      case when tg_op <> 'DELETE' then new.household_id end
    ];
  end if;

  update public.households h
  set plan_inputs_version = h.plan_inputs_version + 1
  where h.id = any (changed);

  return null;
end;
$$;

create trigger dietary_rules_bump_plan_inputs
  after insert or update or delete on public.dietary_rules
  for each row execute function app_private.bump_plan_inputs();
create trigger dinner_settings_bump_plan_inputs
  after insert or update or delete on public.dinner_settings
  for each row execute function app_private.bump_plan_inputs();
create trigger members_bump_plan_inputs
  after insert or update or delete on public.members
  for each row execute function app_private.bump_plan_inputs();
create trigger calendar_events_bump_plan_inputs
  after insert or update or delete on public.calendar_events
  for each row execute function app_private.bump_plan_inputs();
create trigger recipes_bump_plan_inputs
  after insert or update or delete on public.recipes
  for each row execute function app_private.bump_plan_inputs();
create trigger recipe_ingredients_bump_plan_inputs
  after insert or update or delete on public.recipe_ingredients
  for each row execute function app_private.bump_plan_inputs();

create function public.lock_plan(target_plan uuid, expected_version bigint)
returns boolean
language plpgsql
security invoker
set search_path = ''
as $$
declare
  current_version bigint;
begin
  select h.plan_inputs_version into current_version
  from public.weekly_plans p
  join public.households h on h.id = p.household_id
  where p.id = target_plan
  for update of h;

  if current_version is null or current_version <> expected_version then
    return false;
  end if;

  update public.weekly_plans
  set status = 'locked', locked_at = now()
  where id = target_plan;

  return true;
end;
$$;

revoke all on function public.lock_plan(uuid, bigint) from public, anon;
grant execute on function public.lock_plan(uuid, bigint) to authenticated, service_role;
