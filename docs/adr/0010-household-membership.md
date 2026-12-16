# One login per household, created by a database function

The MVP has one login per household. `household_users` is kept, with `user_id` as its primary key, so a second adult can be added later by relaxing that key.

A signed-in user has no insert right on `households` or `household_users`. The first setup action calls `ensure_household()`, a security-definer function that creates the household, the membership and default dinner settings in one transaction for the calling user only. Without it, a user could have inserted a membership row for someone else's household.

Row-level security uses `app_private.is_household_member(household_id)`, a security-definer function in a schema the API does not expose.

Two more writes run as single database functions so they cannot half-finish: `save_check_in_state` for a week's who-is-home and the pantry's use-first flags, and `copy_recipe` for a recipe and its ingredients.

## The database trusts a household's own members

Row-level security keeps households apart. It does not stop a member from working against their own household through the API with their own token. `lock_plan` checks that nothing changed since the caller read the version; it does not check the plan against the food rules, which the app does before calling it. A rule or recipe ingredient written straight to the API, not through the app, does not reopen a locked plan. Both need a member to bypass the app against their own family, so the MVP accepts them.

## Two people on one login

A household shares one sign-in, so two people can have the app open at once. A form must not undo what the other person did while it was open. The check-in form sends the members it showed. Saving writes who is away only for those members. A member added in the meantime stays home, and their food rules apply to the plan.
