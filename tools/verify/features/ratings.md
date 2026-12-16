# Ratings

## Sub-features

- `/week`: this week's locked plan, with a link to rate each dinner already eaten.
- `/tonight`: one tap per person (Loved it, It was OK, Not again), an optional note, and "Add to our regular rotation".
- A Not again rating removes the recipe from future plans. Loved recipes come back sooner.

## How to get to it (user POV)

"This week" in the navigation. "Rate" beside a dinner opens `/tonight?date=...`. `/tonight` alone is today's dinner.

## Driving it with Playwright

- A plan is for next week, so lock it with the date pinned to 2026-12-15, then pin the date to 2026-12-21 and open `/tonight`.
- `page.getByRole("group", { name: "Rating from Mia" }).getByLabel("Not again").check()`, then "Save rating".
- Proof: `meal_ratings` rows (one per member per meal) and `household_recipes.not_again`.

## Gotchas

- A dinner in the future cannot be rated. The Rate link appears only for nights up to today.
- Saving again replaces the earlier ratings. It never adds a second row per member.
