# Planner brief

The planner picks one dinner per night for a household's week. It lives in `lib/planner`, is server-only, and is made of pure functions: data in, plan out, no database calls, no clock, no randomness. A server action loads the data, calls the planner and saves the result.

## What the planner must do

1. Build slots. One dinner slot per night, Monday to Sunday. Each slot has its attendees (household members minus anyone away that night), its servings (the sum of the attendees' portion factors, plus any guest portions), and either a time limit in minutes or a leftovers flag, taken from the household's per-weekday dinner settings.
2. Filter on hard rules. Drop a recipe for a slot when any of its ingredients, primary or alternative, matches a hard rule of anyone eating that night (by ingredient id, allergen tag or diet tag; a rule with no member applies to everyone), when it needs equipment the household lacks, when prep plus cook time exceeds the slot's limit, or when the household marked it "not again". Only dinners are candidates.
3. Score what is left. score = w_c*cuisine + w_r*rating + w_p*pantry + w_q*request - w_n*recency - w_b*cost. Each term is 0 to 1: cuisine match with the household's cuisines, the family's average rating over the last 8 weeks, share of the recipe's ingredients already in the pantry (with "use first" items counting more), a match to a check-in request, how recently it was cooked, and cost against the slot's share of the weekly budget. Equal weights to start. A loved recipe, or one in the regular rotation, comes back sooner.
4. Fill. Tightest slots first (shortest time, most rules). No cuisine or main protein repeated on back-to-back nights. A leftovers slot is paired with an earlier cooked meal, which is then cooked for both nights.
5. Explain. Every chosen meal carries reasons a person can read ("Fits Tuesday's 15 minutes", "Uses the cabbage", "Mia's request"), stored as `score_reasons`.
6. Swap. Re-run the fill for one slot, excluding its current recipe and keeping every locked meal fixed.
7. Degrade. When rules exclude every recipe for a night, that slot is returned unfilled with a clear message and the rest of the week still builds.

## Checks the public functions must pass

- S3.2: a week has 7 dinner slots, and a weekday set to leftovers yields a leftovers slot.
- S3.3: no planned recipe has an ingredient tagged with a hard-rule tag of that night's eaters.
- S3.4: prep plus cook time never exceeds the slot's limit.
- S3.5: servings per slot equal the sum of the attendees' portion factors. A member away that night is excluded.
- S3.6: no cuisine repeats on back-to-back nights.
- S3.7: swapping one night with another locked gives a different valid recipe for the swapped night and leaves the locked one unchanged.
- S3.8: the same inputs give identical plans.
- S3.9: rules that exclude every recipe for one night give a clear message for that night while the rest builds.
- S5.2: a recipe marked "not again" never appears.
- S5.3: a recipe's score after a "Loved it" rating is higher than before.

## Facts about the data

- Recipes: id, title, cuisine, main protein, prep and cook minutes, base servings, cost for the base servings, equipment, tags, and ingredients. Each ingredient link has an ingredient id, a role (`primary` with a quantity, or `alternative` without), and the ingredient's allergen and diet tags.
- Members: id, name, portion factor, whether they usually cook.
- Rules: optional member id, hard or soft, and a target that is either a tag or an ingredient id.
- Dinner settings per weekday: `cook` with max minutes, or `leftovers`.
- Events for the week: a member away on a date, or guest portions on a date.
- Pantry: ingredient id, quantity, and a "use first" flag.
- History: for each recipe, the dates it was cooked and the ratings it got (1 not again, 2 OK, 3 loved), plus per-household "in rotation" and "not again" flags.
- Check-in: free-text requests and an optional budget for this week.
- The existing draft, when rebuilding or swapping: per date, the recipe and whether it is locked.

The servings of a leftovers slot are its own attendees' sum. The shopping list later scales the source meal by its own servings plus those of every leftovers slot that points to it.
