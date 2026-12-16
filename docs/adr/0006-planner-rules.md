# Planner rules the plan left open

The planner is `lib/planner`: three pure functions (`planWeek`, `swapNight`, `explainRecipe`) over one input. Three independent designs were compared before it was written. The points below are choices, not consequences of the plan.

- **Servings.** A night's servings are the sum of its attendees' portion factors plus guests. A leftovers night keeps its own servings, and the night it comes from cooks for both. That keeps S3.5 true and lets the shopping list scale correctly.
- **Leftovers.** A leftovers night pairs with the nearest earlier cooked night. The cooked night prefers recipes that are safe for the leftovers eaters too. If none exists, it is filled for its own eaters and the leftovers night becomes an open night.
- **Variety.** A cuisine never repeats on back-to-back nights. A main protein repeats only when nothing else fits. A recipe appears once per week.
- **Score.** score = cuisine + rating + pantry + request - recency - cost, each term 0 to 1, equal weights. An unrated recipe scores 0.5 for rating. Recency fades over 28 days.
- **Favourites.** A recipe whose recent ratings average 2.5 or more, or that is in the rotation, has its recency penalty capped at 0.45 and fading over 14 days. That is what makes a loved meal come back sooner and makes S5.3 hold even one day after it was cooked.
- **Not again.** One Not again rating from any member removes the recipe for the household. The recipes page can bring it back.
- **Swap.** A swap takes the next recipe after the current one in ranked order and wraps around, so repeated swaps walk through the options.
- **Locks.** A locked meal that now breaks a hard rule becomes an open night with a message. Hard rules beat locks.
- **Soft rules.** Dislikes are stored and shown. They do not change the score yet.
- **What a rule covers.** A rule with no member applies every night, including a night when only guests eat. A hard rule on one ingredient also covers more, by rule type: an allergy or medical rule covers that ingredient's allergen tags (an oyster sauce allergy blocks all shellfish, soy and gluten), and a religious or cultural rule covers its specific food group (no lap cheong blocks pork, not soy, and not every meat). "Nut" or "nuts" becomes two rules, peanut and tree nut. The family page shows what each rule also blocks. A hard rule replaces a won't-eat rule for the same food. An allergy or medical rule on an ingredient with no allergen tag, such as lard, blocks that ingredient only; the family adds "pork" to block all pork, and the form says so when the rule is added.
- **Copies.** A family's copy and its original count as one recipe: only the copy is offered, they never both appear in a week, and cooking dates, ratings, rotation and Not again are shared between them.
- **One check for saved plans.** The plan page, locking a meal and locking the plan all use `findRuleConflicts` on the saved rows. Adding a hard rule or editing a planned recipe puts a locked plan for this week or later back to draft.
- **Stores.** An item is listed under its usual store only if the household shops there. Otherwise it goes under the household's first store.
- **A week that has started.** When a hard rule or a planned recipe changes mid-week, the plan goes back to draft. On the week screen every flagged dinner still ahead can be swapped (a pin does not stop this) or left open, and then the week is locked again. Leaving a dinner open also opens any leftovers night that depended on it, and a night left open stays open through later swaps until the family swaps a dinner into it. The lock refuses while any night ahead breaks a hard rule, leftovers included. Nights already eaten are never rewritten and never block the lock.
- **Locking cannot race a change.** Each household has a `plan_inputs_version` that triggers bump whenever rules, members, attendance, dinner settings, its own recipes or a planned meal's recipe, kind, servings or leftovers link change. Locking reads the version, checks the plan, writes the lists, and then locks through `lock_plan`, which refuses if the version moved or is missing. A meal written into a locked plan reopens that plan in the same write. A plan's status can only become locked inside `lock_plan`, and `plan_inputs_version` cannot be written through the API.

## Requests that say what to avoid

A check-in request boosts recipes that match its words. A request never excludes a recipe; only a food rule does that, and the request box says so and links to the Family page.

- Sentences end at a full stop, semicolon, question mark, exclamation mark or the word "but". A comma, colon or new line does not end one.
- A sentence that contains "allergy", "allergies", "allergic", "intolerant" or "intolerance" boosts nothing.
- In any other sentence, the words after "no", "not", "without", "avoid", "never", "skip", "except", "don't", "can't", "hates", "dislikes" and similar are dropped. Words before it still count, so "more chicken and no fish" boosts chicken, and "no fish and more chicken" boosts nothing. We accept losing the second, because boosting a food the family said to avoid is the worse mistake.
- A family member's name is never a request word, with or without "'s".

Other ways to say avoid ("anything but fish", "pork-free", "less pork") are not recognised.

## A second rule on the same ingredient

What an ingredient rule blocks depends on its kind: an allergy or medical rule covers the ingredient's allergen tags, a religious rule covers its diet tags. One member has one rule per ingredient. When a second hard rule of another kind names the same ingredient, the first rule stays and the tags only the new kind would cover are added as tag rules for that member. The form says what is now also blocked, or that the new rule would block nothing more.
