create function app_private.reopen_plan_on_meal_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.weekly_plans p
  set status = 'draft'
  where p.status = 'locked'
    and p.id in (
      case when tg_op <> 'INSERT' then old.plan_id end,
      case when tg_op <> 'DELETE' then new.plan_id end
    );
  return null;
end;
$$;

create trigger planned_meals_added_or_removed_bump
  after insert or delete on public.planned_meals
  for each row execute function app_private.bump_plan_inputs();
create trigger planned_meals_changed_bump
  after update on public.planned_meals
  for each row
  when (
    old.recipe_id is distinct from new.recipe_id
    or old.kind is distinct from new.kind
    or old.servings is distinct from new.servings
    or old.leftover_of is distinct from new.leftover_of
  )
  execute function app_private.bump_plan_inputs();

create trigger planned_meals_added_or_removed_reopen
  after insert or delete on public.planned_meals
  for each row execute function app_private.reopen_plan_on_meal_change();
create trigger planned_meals_changed_reopen
  after update on public.planned_meals
  for each row
  when (
    old.recipe_id is distinct from new.recipe_id
    or old.kind is distinct from new.kind
    or old.servings is distinct from new.servings
    or old.leftover_of is distinct from new.leftover_of
  )
  execute function app_private.reopen_plan_on_meal_change();

create function app_private.only_lock_plan_locks()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status = 'locked'
    and (tg_op = 'INSERT' or old.status <> 'locked')
    and coalesce(current_setting('app.locking_plan', true), '') <> 'on'
  then
    raise exception 'a plan is locked through lock_plan only' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger weekly_plans_only_lock_plan_locks
  before insert or update on public.weekly_plans
  for each row execute function app_private.only_lock_plan_locks();

create or replace function public.lock_plan(target_plan uuid, expected_version bigint)
returns boolean
language plpgsql
security invoker
set search_path = ''
as $$
declare
  current_version bigint;
begin
  if expected_version is null then
    return false;
  end if;

  select h.plan_inputs_version into current_version
  from public.weekly_plans p
  join public.households h on h.id = p.household_id
  where p.id = target_plan
  for update of h;

  if current_version is null or current_version <> expected_version then
    return false;
  end if;

  perform set_config('app.locking_plan', 'on', true);
  update public.weekly_plans
  set status = 'locked', locked_at = now()
  where id = target_plan;
  perform set_config('app.locking_plan', 'off', true);

  return true;
end;
$$;

revoke update on public.households from authenticated;
grant update (name, weekly_budget, cuisines, equipment, stores, shop_day, weekend_prep, setup_completed_at)
  on public.households to authenticated;
