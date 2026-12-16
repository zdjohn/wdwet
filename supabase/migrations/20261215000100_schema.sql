create schema if not exists app_private;

create type public.meal_type as enum ('dinner', 'breakfast', 'school_lunch');
create type public.dinner_mode as enum ('cook', 'leftovers');
create type public.rule_kind as enum ('allergy', 'medical', 'religious', 'dislike');
create type public.plan_status as enum ('draft', 'locked');
create type public.event_kind as enum ('away', 'guest', 'note');
create type public.recipe_source as enum ('notion', 'added', 'family');
create type public.ingredient_role as enum ('primary', 'alternative');
create type public.shopping_state as enum ('needed', 'in_pantry', 'staple');
create type public.meal_kind as enum ('cook', 'leftovers', 'unfilled');
create type public.prep_timing as enum ('weekend', 'night_before');

create table public.households (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(btrim(name)) between 1 and 80),
  weekly_budget numeric(8, 2) not null default 0 check (weekly_budget >= 0),
  cuisines text[] not null default '{}',
  equipment text[] not null default '{oven,microwave,rice_cooker,blender,wok,steamer}',
  stores text[] not null default '{supermarket}',
  shop_day smallint not null default 6 check (shop_day between 1 and 7),
  weekend_prep boolean not null default true,
  setup_completed_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.household_users (
  user_id uuid primary key references auth.users (id) on delete cascade,
  household_id uuid not null references public.households (id) on delete cascade,
  role text not null default 'owner' check (role in ('owner', 'adult')),
  created_at timestamptz not null default now()
);
create index household_users_household_id_idx on public.household_users (household_id);

create table public.dinner_settings (
  household_id uuid not null references public.households (id) on delete cascade,
  weekday smallint not null check (weekday between 1 and 7),
  mode public.dinner_mode not null,
  max_minutes smallint check (max_minutes between 5 and 240),
  primary key (household_id, weekday),
  check ((mode = 'cook') = (max_minutes is not null))
);

create table public.members (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  name text not null check (length(btrim(name)) between 1 and 60),
  birth_year smallint check (birth_year between 1900 and 2100),
  portion_factor numeric(3, 2) not null default 1 check (portion_factor > 0 and portion_factor <= 3),
  kids_version boolean not null default false,
  usually_cooks boolean not null default false,
  created_at timestamptz not null default now(),
  unique (id, household_id)
);
create index members_household_id_idx on public.members (household_id);

create table public.ingredients (
  id text primary key check (id ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name text not null unique,
  aisle text not null check (aisle in ('Fruit and veg', 'Meat and seafood', 'Dairy and eggs', 'Bakery', 'Fridge', 'Frozen', 'Pantry')),
  store text not null check (store in ('supermarket', 'asian_grocer', 'market')),
  unit text not null check (unit in ('g', 'ml', 'each')),
  pack_size numeric(10, 2) not null check (pack_size > 0),
  pack_label text not null,
  unit_cost numeric(8, 2) not null check (unit_cost >= 0),
  allergen_tags text[] not null default '{}',
  diet_tags text[] not null default '{}',
  is_staple boolean not null default false
);

create table public.dietary_rules (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  member_id uuid,
  kind public.rule_kind not null,
  ingredient_id text references public.ingredients (id),
  tag text,
  label text not null check (length(btrim(label)) between 1 and 60),
  is_hard boolean not null,
  created_at timestamptz not null default now(),
  foreign key (member_id, household_id) references public.members (id, household_id) on delete cascade,
  check (num_nonnulls(ingredient_id, tag) = 1)
);
create index dietary_rules_household_id_idx on public.dietary_rules (household_id);
create unique index dietary_rules_unique_idx on public.dietary_rules (
  household_id,
  coalesce(member_id, '00000000-0000-0000-0000-000000000000'::uuid),
  coalesce(ingredient_id, ''),
  coalesce(tag, '')
);

create table public.calendar_events (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  member_id uuid,
  date date not null,
  kind public.event_kind not null,
  label text not null default '' check (length(label) <= 80),
  portions numeric(3, 2) check (portions > 0 and portions <= 9),
  created_at timestamptz not null default now(),
  foreign key (member_id, household_id) references public.members (id, household_id) on delete cascade,
  check ((kind = 'away') = (member_id is not null)),
  check ((kind = 'guest') = (portions is not null))
);
create index calendar_events_household_date_idx on public.calendar_events (household_id, date);
create unique index calendar_events_away_idx on public.calendar_events (member_id, date) where kind = 'away';

create table public.pantry_items (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  ingredient_id text not null references public.ingredients (id),
  qty numeric(10, 2) not null check (qty > 0),
  unit text not null check (unit in ('g', 'ml', 'each')),
  expires_on date,
  use_first boolean not null default false,
  created_at timestamptz not null default now(),
  unique (household_id, ingredient_id)
);

create table public.recipes (
  id uuid primary key default gen_random_uuid(),
  owner_household_id uuid references public.households (id) on delete cascade,
  copied_from uuid references public.recipes (id) on delete set null,
  title text not null check (length(btrim(title)) between 1 and 120),
  meal_type public.meal_type not null default 'dinner',
  cuisine text not null check (length(btrim(cuisine)) between 1 and 40),
  main_protein text not null check (main_protein in ('chicken', 'beef', 'pork', 'lamb', 'fish', 'shellfish', 'egg', 'tofu', 'legume', 'vegetable')),
  prep_min smallint not null check (prep_min >= 0),
  cook_min smallint not null check (cook_min >= 0),
  servings numeric(4, 1) not null check (servings > 0),
  cost numeric(8, 2) not null default 0 check (cost >= 0),
  equipment text[] not null default '{}',
  tags text[] not null default '{}',
  method text not null default '',
  prep_steps jsonb not null default '[]'::jsonb check (jsonb_typeof(prep_steps) = 'array'),
  source public.recipe_source not null,
  source_url text,
  created_at timestamptz not null default now(),
  check ((source = 'family') = (owner_household_id is not null))
);
create index recipes_owner_household_id_idx on public.recipes (owner_household_id);
create index recipes_meal_type_idx on public.recipes (meal_type);

create table public.recipe_ingredients (
  id uuid primary key default gen_random_uuid(),
  recipe_id uuid not null references public.recipes (id) on delete cascade,
  ingredient_id text not null references public.ingredients (id),
  role public.ingredient_role not null default 'primary',
  qty numeric(10, 2) check (qty > 0),
  unit text check (unit in ('g', 'ml', 'each')),
  display text not null check (length(btrim(display)) > 0),
  position smallint not null default 0,
  unique (recipe_id, ingredient_id),
  check ((role = 'primary') = (qty is not null and unit is not null))
);
create index recipe_ingredients_ingredient_id_idx on public.recipe_ingredients (ingredient_id);

create table public.household_recipes (
  household_id uuid not null references public.households (id) on delete cascade,
  recipe_id uuid not null references public.recipes (id) on delete cascade,
  in_rotation boolean not null default false,
  not_again boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (household_id, recipe_id)
);

create table public.weekly_plans (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  week_start date not null check (extract(isodow from week_start) = 1),
  status public.plan_status not null default 'draft',
  est_cost numeric(8, 2) not null default 0 check (est_cost >= 0),
  requests text not null default '' check (length(requests) <= 500),
  budget_override numeric(8, 2) check (budget_override >= 0),
  built_at timestamptz,
  locked_at timestamptz,
  created_at timestamptz not null default now(),
  unique (household_id, week_start),
  unique (id, household_id)
);

create table public.planned_meals (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null,
  household_id uuid not null references public.households (id) on delete cascade,
  date date not null,
  slot text not null default 'dinner' check (slot = 'dinner'),
  kind public.meal_kind not null,
  recipe_id uuid references public.recipes (id) on delete set null,
  cook_member_id uuid,
  servings numeric(5, 2) not null check (servings >= 0),
  leftover_of uuid references public.planned_meals (id) on delete set null,
  locked boolean not null default false,
  score_reasons jsonb not null default '[]'::jsonb check (jsonb_typeof(score_reasons) = 'array'),
  message text,
  rating_note text not null default '' check (length(rating_note) <= 500),
  foreign key (plan_id, household_id) references public.weekly_plans (id, household_id) on delete cascade,
  foreign key (cook_member_id, household_id) references public.members (id, household_id) on delete set null (cook_member_id),
  unique (plan_id, date, slot),
  unique (id, household_id),
  check (kind <> 'unfilled' or (recipe_id is null and message is not null))
);
create index planned_meals_household_id_idx on public.planned_meals (household_id);
create index planned_meals_recipe_id_idx on public.planned_meals (recipe_id);

create table public.shopping_items (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null,
  household_id uuid not null references public.households (id) on delete cascade,
  ingredient_id text not null references public.ingredients (id),
  needed_qty numeric(10, 2) not null check (needed_qty > 0),
  qty numeric(10, 2) not null check (qty > 0),
  unit text not null check (unit in ('g', 'ml', 'each')),
  packs integer not null check (packs > 0),
  store text not null,
  aisle text not null,
  for_dates date[] not null default '{}',
  bought boolean not null default false,
  state public.shopping_state not null default 'needed',
  added_back boolean not null default false,
  foreign key (plan_id, household_id) references public.weekly_plans (id, household_id) on delete cascade,
  unique (plan_id, ingredient_id)
);
create index shopping_items_household_id_idx on public.shopping_items (household_id);

create table public.prep_tasks (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null,
  household_id uuid not null references public.households (id) on delete cascade,
  planned_meal_id uuid not null,
  timing public.prep_timing not null,
  due_at date not null,
  description text not null check (length(btrim(description)) > 0),
  done boolean not null default false,
  foreign key (plan_id, household_id) references public.weekly_plans (id, household_id) on delete cascade,
  foreign key (planned_meal_id, household_id) references public.planned_meals (id, household_id) on delete cascade,
  unique (planned_meal_id, description)
);
create index prep_tasks_household_id_idx on public.prep_tasks (household_id);
create index prep_tasks_plan_id_idx on public.prep_tasks (plan_id);

create table public.meal_ratings (
  id uuid primary key default gen_random_uuid(),
  planned_meal_id uuid not null,
  household_id uuid not null references public.households (id) on delete cascade,
  member_id uuid not null,
  score smallint not null check (score between 1 and 3),
  note text not null default '' check (length(note) <= 500),
  updated_at timestamptz not null default now(),
  foreign key (planned_meal_id, household_id) references public.planned_meals (id, household_id) on delete cascade,
  foreign key (member_id, household_id) references public.members (id, household_id) on delete cascade,
  unique (planned_meal_id, member_id)
);
create index meal_ratings_household_id_idx on public.meal_ratings (household_id);

create table public.reviews (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  month date not null,
  summary jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  unique (household_id, month)
);
