alter table public.households
  alter column weekly_budget drop not null,
  alter column weekly_budget drop default;
