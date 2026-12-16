# Check-in and plan

## Sub-features

- Check-in: who is home each night, guests and notes, pantry and "use up first", this week's budget, requests.
- Build the plan: seven nights, each cooked, leftovers or open, with reasons.
- Lock a meal, swap a meal, rebuild unlocked nights, lock the plan.

## How to get to it (user POV)

"Plan next week" in the navigation opens the check-in. "Build next week's plan" saves it and shows the plan. "Lock plan and make shopping list" locks it and opens the shopping list.

## Driving it with Playwright

- Pin the date first: `pinToday(page, "2026-12-15", baseURL)`. Next week is then 21 to 27 December 2026.
- `startFamilyAtCheckIn` and `buildPlanInBrowser` in `tests/e2e/support/plan.ts`.
- Attendance: `page.getByLabel("Sam home on Tuesday").uncheck()`.
- Each night is a `plan-night` with `data-date`, `data-kind` (`cook`, `leftovers`, `unfilled`) and `data-recipe`.
- Proof: rows in `planned_meals` joined to `recipes` and `ingredients`, via `plannedMeals(householdId)`.

## Gotchas

- The seeded Test family's Thursday is a leftovers night, so it has no Swap or Lock button.
- Swapping a meal on a locked plan puts the plan back to draft until it is locked again.
- The "Requests" textbox must be found by role: `getByRole("textbox", { name: "Requests" })`.
