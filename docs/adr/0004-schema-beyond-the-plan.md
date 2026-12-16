# Tables and columns the plan did not list

The plan's data model has 14 entities plus `household_users`. The mockups need more, so the schema adds:

- `dinner_settings`: one row per household and weekday, either `cook` with a time limit or `leftovers`. It replaces `households.weeknight_minutes`. A check constraint makes a leftovers row with a time limit impossible.
- `household_recipes`: per household and recipe, `in_rotation` and `not_again`.
- `households.weekend_prep`, `households.setup_completed_at`, `households.plan_inputs_version`.
- `members.usually_cooks`.
- `weekly_plans.requests`, `budget_override`, `built_at`, `locked_at`: the check-in is stored on the plan row for its week. `locked_at` is when the plan was last locked and is kept when a later swap puts the plan back to draft. `status` says whether it is locked now. The shopping page uses the pair to say the plan changed after the list was made.
- `planned_meals.kind` (cook, leftovers, unfilled), `locked`, `message`, `rating_note`. One note per dinner lives here, not on each rating.
- `ingredients.store`, `pack_size`, `pack_label`, `diet_tags`, `is_staple`.
- `recipes.meal_type`, `main_protein`, `method`, `prep_steps`, `source`, `source_url`, plus `owner_household_id` and `copied_from` from the accepted doc suggestions.
- `recipe_ingredients.role`, `display`, `position`.
- `shopping_items.state` (needed, in_pantry, staple), `added_back`, `needed_qty`, `packs`, `for_dates`.
- `pantry_items.use_first`, `calendar_events.label` and `portions`, `prep_tasks.timing`, `dietary_rules.label`.

Every household table carries `household_id`. Child tables use composite foreign keys where both ends are household rows, so a row cannot point at another household's plan, meal or member. Pointers to recipes (`planned_meals.recipe_id`, `household_recipes.recipe_id`, `recipes.copied_from`) and `planned_meals.leftover_of` are plain foreign keys, because shared recipes have no household. Restrictive row-level security policies require the target to be a row the writer can see.
