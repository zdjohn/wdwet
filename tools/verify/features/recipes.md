# Recipes

## Sub-features

- Browse and search shared recipes and the family's own, by meal and by state.
- Add a family recipe from canonical ingredients.
- Copy a shared recipe and edit the copy.
- Bring back a recipe marked Not again.

## How to get to it (user POV)

"Recipes" in the navigation. "+ Add a recipe" opens the form. On a shared recipe, "Copy and edit" makes the family's own copy.

## Driving it with Playwright

- `/recipes?meal=all` shows the count in `recipe-count` (163 after a fresh reset). Cards are `recipe-card`.
- Form fields: `Recipe name`, `Ingredient 1`, `Amount 1`, the `Method` textbox, then "Save recipe".
- Proof: `recipes` rows with `owner_household_id` set, `source = 'family'`, and `copied_from` for a copy.

## Gotchas

- Ingredients come from a fixed list. There is no free-text ingredient, by design.
- Amounts are in the ingredient's own base unit (g, ml or each), shown beside the amount field.
- A family recipe is invisible to other households. The pgTAP test proves it.
