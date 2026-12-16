begin;

create extension if not exists pgtap with schema extensions;

select plan(28);

select cmp_ok(
  (select count(*) from public.recipes where owner_household_id is null),
  '>=',
  150::bigint,
  'S1.2 at least 150 shared recipes are seeded'
);

select is(
  (
    select count(*)
    from public.recipes r
    where not exists (
      select 1 from public.recipe_ingredients ri
      where ri.recipe_id = r.id and ri.role = 'primary'
    )
  ),
  0::bigint,
  'S1.2 every seeded recipe has ingredients'
);

select is(
  (
    select count(*)
    from public.recipe_ingredients ri
    left join public.ingredients i on i.id = ri.ingredient_id
    where i.id is null
  ),
  0::bigint,
  'S1.2 every recipe ingredient links to a canonical ingredient'
);

select is(
  (
    select coalesce(string_agg(c.relname, ', ' order by c.relname), '')
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity
  ),
  '',
  'S1.3 no public table is without row-level security'
);

select is(
  (
    select coalesce(string_agg(distinct table_name, ', ' order by table_name), '')
    from information_schema.role_table_grants
    where table_schema = 'public' and grantee = 'anon'
  ),
  '',
  'S1.3 the anonymous role has no table privileges'
);

insert into public.calendar_events (household_id, member_id, date, kind)
values ('bbbbbbbb-0000-4000-8000-000000000001', 'cccccccc-0000-4000-8000-000000000002', '2026-12-22', 'away');

insert into public.pantry_items (household_id, ingredient_id, qty, unit)
select 'bbbbbbbb-0000-4000-8000-000000000001', id, 1, unit from public.ingredients order by id limit 1;

insert into public.recipes (id, owner_household_id, title, cuisine, main_protein, prep_min, cook_min, servings, source)
values (
  'eeeeeeee-0000-4000-8000-000000000001', 'bbbbbbbb-0000-4000-8000-000000000001',
  'Test family secret stew', 'Italian', 'vegetable', 10, 20, 4, 'family'
);

insert into public.recipe_ingredients (recipe_id, ingredient_id, qty, unit, display)
select 'eeeeeeee-0000-4000-8000-000000000001', id, 1, unit, name from public.ingredients order by id limit 1;

insert into public.household_recipes (household_id, recipe_id, not_again)
values ('bbbbbbbb-0000-4000-8000-000000000001', 'eeeeeeee-0000-4000-8000-000000000001', true);

insert into public.weekly_plans (id, household_id, week_start)
values ('ffffffff-0000-4000-8000-000000000001', 'bbbbbbbb-0000-4000-8000-000000000001', '2026-12-21');

insert into public.planned_meals (id, plan_id, household_id, date, kind, recipe_id, servings)
values (
  'ffffffff-0000-4000-8000-000000000002', 'ffffffff-0000-4000-8000-000000000001',
  'bbbbbbbb-0000-4000-8000-000000000001', '2026-12-21', 'cook', 'eeeeeeee-0000-4000-8000-000000000001', 3.25
);

insert into public.shopping_items (plan_id, household_id, ingredient_id, needed_qty, qty, unit, packs, store, aisle)
select
  'ffffffff-0000-4000-8000-000000000001', 'bbbbbbbb-0000-4000-8000-000000000001',
  id, 1, pack_size, unit, 1, store, aisle
from public.ingredients order by id limit 1;

insert into public.prep_tasks (plan_id, household_id, planned_meal_id, timing, due_at, description)
values (
  'ffffffff-0000-4000-8000-000000000001', 'bbbbbbbb-0000-4000-8000-000000000001',
  'ffffffff-0000-4000-8000-000000000002', 'weekend', '2026-12-20', 'Batch-cook the stew'
);

insert into public.meal_ratings (planned_meal_id, household_id, member_id, score)
values (
  'ffffffff-0000-4000-8000-000000000002', 'bbbbbbbb-0000-4000-8000-000000000001',
  'cccccccc-0000-4000-8000-000000000001', 3
);

insert into public.reviews (household_id, month)
values ('bbbbbbbb-0000-4000-8000-000000000001', '2026-12-01');

create temporary table household_table_counts (
  table_name text primary key,
  as_owner bigint not null,
  as_other bigint
) on commit drop;
grant all on household_table_counts to authenticated;

create function pg_temp.test_family_rows(target text)
returns bigint
language plpgsql
as $$
declare
  found bigint;
begin
  if target = 'households' then
    select count(*) into found from public.households where id = 'bbbbbbbb-0000-4000-8000-000000000001';
  elsif target = 'recipes' then
    select count(*) into found from public.recipes
    where owner_household_id = 'bbbbbbbb-0000-4000-8000-000000000001';
  elsif target = 'recipe_ingredients' then
    select count(*) into found from public.recipe_ingredients
    where recipe_id = 'eeeeeeee-0000-4000-8000-000000000001';
  else
    execute format(
      'select count(*) from public.%I where household_id = %L',
      target, 'bbbbbbbb-0000-4000-8000-000000000001'
    ) into found;
  end if;
  return found;
end;
$$;

insert into household_table_counts (table_name, as_owner)
select t.table_name, pg_temp.test_family_rows(t.table_name)
from (
  select c.table_name::text
  from information_schema.columns c
  join information_schema.tables t
    on t.table_schema = c.table_schema and t.table_name = c.table_name and t.table_type = 'BASE TABLE'
  where c.table_schema = 'public' and c.column_name = 'household_id'
  union
  select unnest(array['households', 'recipes', 'recipe_ingredients'])
) t;

select is(
  (select coalesce(string_agg(table_name, ', ' order by table_name), '') from household_table_counts where as_owner = 0),
  '',
  'S1.5 the Test family has rows in every household table before the check'
);

select cmp_ok(
  (select count(*) from household_table_counts),
  '>=',
  15::bigint,
  'S1.5 every household table is covered'
);

insert into public.weekly_plans (id, household_id, week_start)
values ('ffffffff-0000-4000-8000-000000000011', 'bbbbbbbb-0000-4000-8000-000000000002', '2026-12-21');

set local role authenticated;
select set_config(
  'request.jwt.claims',
  '{"sub":"aaaaaaaa-0000-4000-8000-000000000002","role":"authenticated"}',
  true
);

update household_table_counts set as_other = pg_temp.test_family_rows(table_name);

select throws_ok(
  $$insert into public.planned_meals (plan_id, household_id, date, kind, recipe_id, servings)
    select wp.id, wp.household_id, '2026-12-22', 'cook', 'eeeeeeee-0000-4000-8000-000000000001', 2
    from public.weekly_plans wp$$,
  '42501',
  null,
  'S1.5 the Other family cannot plan a meal that points at the Test family''s private recipe'
);

select throws_ok(
  $$insert into public.household_recipes (household_id, recipe_id, not_again)
    values ('bbbbbbbb-0000-4000-8000-000000000002', 'eeeeeeee-0000-4000-8000-000000000001', true)$$,
  '42501',
  null,
  'S1.5 the Other family cannot attach state to the Test family''s private recipe'
);

select throws_ok(
  $$insert into public.recipes (owner_household_id, copied_from, title, cuisine, main_protein, prep_min, cook_min, servings, source)
    values (
      'bbbbbbbb-0000-4000-8000-000000000002', 'eeeeeeee-0000-4000-8000-000000000001',
      'Stolen stew', 'Italian', 'vegetable', 10, 20, 4, 'family'
    )$$,
  '42501',
  null,
  'S1.5 the Other family cannot copy the Test family''s private recipe'
);

reset role;

select is(
  (
    select coalesce(string_agg(table_name || '=' || as_other, ', ' order by table_name), '')
    from household_table_counts
    where as_other is distinct from 0
  ),
  '',
  'S1.5 the Other family''s user reads zero Test family rows from every household table'
);

create function pg_temp.version_of_test_family()
returns bigint
language sql
as $$ select plan_inputs_version from public.households where id = 'bbbbbbbb-0000-4000-8000-000000000001' $$;

create temporary table bumps (step text primary key, before bigint, after bigint) on commit drop;

insert into bumps (step, before) values ('member', pg_temp.version_of_test_family());
update public.members set portion_factor = 0.9 where id = 'cccccccc-0000-4000-8000-000000000003';
update bumps set after = pg_temp.version_of_test_family() where step = 'member';

insert into bumps (step, before) values ('dinner setting', pg_temp.version_of_test_family());
update public.dinner_settings set max_minutes = 20
where household_id = 'bbbbbbbb-0000-4000-8000-000000000001' and weekday = 1;
update bumps set after = pg_temp.version_of_test_family() where step = 'dinner setting';

insert into bumps (step, before) values ('attendance', pg_temp.version_of_test_family());
insert into public.calendar_events (household_id, member_id, date, kind)
values ('bbbbbbbb-0000-4000-8000-000000000001', 'cccccccc-0000-4000-8000-000000000001', '2026-12-23', 'away');
update bumps set after = pg_temp.version_of_test_family() where step = 'attendance';

insert into bumps (step, before) values ('own recipe', pg_temp.version_of_test_family());
update public.recipes set title = 'Renamed stew' where id = 'eeeeeeee-0000-4000-8000-000000000001';
update bumps set after = pg_temp.version_of_test_family() where step = 'own recipe';

insert into bumps (step, before) values ('recipe ingredient', pg_temp.version_of_test_family());
update public.recipe_ingredients set qty = 2 where recipe_id = 'eeeeeeee-0000-4000-8000-000000000001';
update bumps set after = pg_temp.version_of_test_family() where step = 'recipe ingredient';

insert into bumps (step, before) values ('planned meal', pg_temp.version_of_test_family());
update public.planned_meals set servings = 4 where id = 'ffffffff-0000-4000-8000-000000000002';
update bumps set after = pg_temp.version_of_test_family() where step = 'planned meal';

insert into bumps (step, before) values ('planned meal recipe', pg_temp.version_of_test_family());
update public.planned_meals set recipe_id = (select id from public.recipes where owner_household_id is null order by id limit 1)
where id = 'ffffffff-0000-4000-8000-000000000002';
update bumps set after = pg_temp.version_of_test_family() where step = 'planned meal recipe';
update public.planned_meals set recipe_id = 'eeeeeeee-0000-4000-8000-000000000001'
where id = 'ffffffff-0000-4000-8000-000000000002';

insert into bumps (step, before) values ('rating note', pg_temp.version_of_test_family());
update public.planned_meals set rating_note = 'nice' where id = 'ffffffff-0000-4000-8000-000000000002';
update bumps set after = pg_temp.version_of_test_family() where step = 'rating note';

select is(
  (select coalesce(string_agg(step, ', ' order by step), '') from bumps where step <> 'rating note' and after <= before),
  '',
  'R3-S3 a change to members, dinner settings, attendance, own recipes, their ingredients or planned meals bumps the version'
);

select is(
  (select after - before from bumps where step = 'rating note'),
  0::bigint,
  'R3-B2 a rating note on a planned meal does not bump the version'
);

select is(
  public.lock_plan('ffffffff-0000-4000-8000-000000000001', null),
  false,
  'R3-S2 locking with no version is refused'
);

select throws_ok(
  $$update public.weekly_plans set status = 'locked' where id = 'ffffffff-0000-4000-8000-000000000001'$$,
  '42501',
  null,
  'R3-S2 a plan cannot be locked by writing its status directly'
);

create temporary table version_before on commit drop as
select plan_inputs_version as v from public.households where id = 'bbbbbbbb-0000-4000-8000-000000000001';

insert into public.dietary_rules (household_id, member_id, kind, tag, label, is_hard)
values ('bbbbbbbb-0000-4000-8000-000000000001', null, 'allergy', 'sesame', 'sesame', true);

select cmp_ok(
  (select plan_inputs_version from public.households where id = 'bbbbbbbb-0000-4000-8000-000000000001'),
  '>',
  (select v from version_before),
  'R2-B2 adding a food rule bumps the household''s plan inputs version'
);

select is(
  public.lock_plan('ffffffff-0000-4000-8000-000000000001', (select v from version_before)),
  false,
  'R2-B2 locking with a version read before the rule was added is refused'
);

select is(
  (select status::text from public.weekly_plans where id = 'ffffffff-0000-4000-8000-000000000001'),
  'draft',
  'R2-B2 the refused plan stays a draft'
);

select is(
  public.lock_plan(
    'ffffffff-0000-4000-8000-000000000001',
    (select plan_inputs_version from public.households where id = 'bbbbbbbb-0000-4000-8000-000000000001')
  ),
  true,
  'R2-B2 locking with the current version succeeds'
);

update public.planned_meals set rating_note = 'still locked' where id = 'ffffffff-0000-4000-8000-000000000002';

select is(
  (select status::text from public.weekly_plans where id = 'ffffffff-0000-4000-8000-000000000001'),
  'locked',
  'R3-B2 a rating note leaves a locked plan locked'
);

update public.planned_meals set kind = 'unfilled', recipe_id = null, message = 'cleared'
where id = 'ffffffff-0000-4000-8000-000000000002';

select is(
  (select status::text from public.weekly_plans where id = 'ffffffff-0000-4000-8000-000000000001'),
  'draft',
  'R3-B2 changing a meal in a locked plan reopens the plan in the same write'
);

insert into public.pantry_items (id, household_id, ingredient_id, qty, unit, use_first)
select 'abababab-0000-4000-8000-000000000001', 'bbbbbbbb-0000-4000-8000-000000000001', id, 1, unit, false
from public.ingredients order by id desc limit 1;

select public.save_check_in_state(
  'bbbbbbbb-0000-4000-8000-000000000001', '2026-12-21', '[]'::jsonb,
  array['abababab-0000-4000-8000-000000000001']::uuid[]
);

select is(
  (
    select string_agg(use_first::text, ',' order by use_first)
    from public.pantry_items where household_id = 'bbbbbbbb-0000-4000-8000-000000000001'
  ),
  'false,true',
  'R3-S3 saving the check-in sets use-first on exactly the chosen pantry items'
);

set local role authenticated;
select set_config(
  'request.jwt.claims',
  '{"sub":"aaaaaaaa-0000-4000-8000-000000000002","role":"authenticated"}',
  true
);

select throws_ok(
  $$update public.households set plan_inputs_version = 0 where id = 'bbbbbbbb-0000-4000-8000-000000000002'$$,
  '42501',
  null,
  'R4-S4 a member cannot write the plan inputs version'
);

select lives_ok(
  $$update public.households set name = 'Other family' where id = 'bbbbbbbb-0000-4000-8000-000000000002'$$,
  'R4-S4 a member can still edit their household name'
);

select throws_ok(
  $$select public.save_check_in_state(
      'bbbbbbbb-0000-4000-8000-000000000001', '2026-12-21',
      '[{"member_id":"cccccccc-0000-4000-8000-000000000001","date":"2026-12-21"}]'::jsonb, '{}'::uuid[]
    )$$,
  '42501',
  null,
  'R2-S5 the Other family cannot write the Test family''s attendance'
);

select is(
  public.copy_recipe('eeeeeeee-0000-4000-8000-000000000001', 'bbbbbbbb-0000-4000-8000-000000000002'),
  null,
  'R2-S5 the Other family cannot copy a recipe it cannot see'
);

select throws_ok(
  $$select public.save_check_in_state(
      'bbbbbbbb-0000-4000-8000-000000000002', '2026-12-21',
      '[{"member_id":"cccccccc-0000-4000-8000-000000000011","date":"2026-12-22"},
        {"member_id":"cccccccc-0000-4000-8000-000000000001","date":"2026-12-22"}]'::jsonb, '{}'::uuid[]
    )$$,
  '23503',
  null,
  'R2-S5 attendance naming another household''s member fails as a whole'
);

reset role;

select is(
  (select count(*) from public.calendar_events where household_id = 'bbbbbbbb-0000-4000-8000-000000000002'),
  0::bigint,
  'R2-S5 the failed attendance write left nothing behind'
);

select * from finish();

rollback;
