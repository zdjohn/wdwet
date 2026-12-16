# An alternative ingredient counts for food rules

Many source lines offer a choice ("400 g pork ribs or chicken drumsticks"). We store the first option as a `primary` row with a quantity and every other option as an `alternative` row with no quantity. The planner filters on both, so a recipe that offers pork as an option is treated as containing pork and is never planned for a no-pork household. The shopping list buys primary rows only.

We chose the cautious reading over planning the recipe with a note to use the safe option, because a missed note is an allergy incident.

## Foods named only in the method

Some methods name a food the ingredient list leaves out ("fry the onion in butter/oil", "dip in soy", "serve with rice"). The importer reads each method for catalogue foods, tagged or not, that the recipe has no row for. "Salted" counts as salt.

A match is taken as a listed ingredient under a shorter name, and left alone, only when a listed ingredient's own name ends with it: "the stock" for anchovy stock, "the noodles" for rice noodles. A word inside another food's name does not count, so rice vinegar does not cover "serve with rice".

For every other match:

- A food with an allergen or diet tag stops the import until `scripts/recipes/method-foods.ts` holds a decision for that recipe and food, with the reason. `contains: true` stores the food as an `alternative` row. `contains: false` records why the word is not that food, for example "roll" used as a verb.
- A food with no tag is stored as an `alternative` row without asking. Only a rule on that one ingredient can match it, so the cautious reading costs nothing else. The table can still say `contains: false`.

The table can also say `contains: true` for a match the importer took as listed, for example plain oil in a recipe that lists only sesame oil. A decision the method no longer needs stops the import, so the table cannot go stale. A family's own recipe is not read this way. Its ingredients are what the family picked from the list.

## Removing an alternative from a family copy

A copy keeps the original's alternative rows, so it stays as cautious as the original. The edit form lists them under "Can also be made with" and the family can untick one it never uses. Only alternatives the form showed can be removed, so an old form or a direct request cannot drop one by leaving it out.
