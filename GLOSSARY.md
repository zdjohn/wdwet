# Weekly Table

A family plans, shops for and rates a week of dinners, then repeats the loop the next week.

## Language

### People

**Household**:
One family that plans together. All of its data is private to it.
_Avoid_: Account, tenant, family (in code)

**Member**:
A person who eats with the household. A member has no login of their own.
_Avoid_: User, person

**Portion factor**:
How much a member eats compared with one adult, where an adult is 1.

**Food rule**:
Something a member, or everyone, does not eat: an allergy, a medical diet, a religious or cultural rule, or a dislike.
_Avoid_: Restriction, preference, dietary rule (in the interface)

**Hard rule**:
A food rule the planner never breaks. Allergies, medical diets and religious or cultural rules are hard.

**Soft rule**:
A dislike. It is recorded and does not remove recipes.

### Recipes

**Shared recipe**:
A recipe every signed-in household can read and nobody can change.
_Avoid_: Global recipe, seed recipe

**Family recipe**:
A recipe a household owns, either written from scratch or as a copy of a shared recipe.
_Avoid_: Custom recipe, private recipe

**Ingredient**:
One canonical thing you can buy, with its aisle, store, pack and tags. Recipes link to ingredients and never hold free text.

**Alternative**:
An ingredient a recipe offers in place of another ("pork mince or chicken"). It has no quantity and still counts for food rules.

**Allergen tag**:
A marker on an ingredient for one of nine allergens.

**Diet tag**:
A marker on an ingredient for a food group a rule can name, such as pork or alcohol.

**Staple**:
An ingredient a kitchen is assumed to hold, such as salt or cooking oil. It is left off the shopping list unless added back.

**Pack**:
The smallest amount of an ingredient a shop sells. Shopping quantities round up to whole packs.

### The week

**Week**:
Monday to Sunday.

**Check-in**:
The weekend step where the household says who is home, what is different, what to use up, and any requests for next week.

**Request**:
Free text in the check-in asking for a dish or food next week.

**Dinner setting**:
What a weekday allows: cooking within a time limit, or leftovers.

**Slot**:
One night's dinner before a meal is chosen: who eats, how many servings, and the dinner setting.

**Plan**:
The seven dinners for one week. A plan is a draft until it is locked.
_Avoid_: Menu, schedule

**Night**:
One day of a plan. It is cooked, leftovers, or open.

**Open night**:
A night with no meal, with a message saying why.
_Avoid_: Empty slot, unfilled (in the interface)

**Leftovers night**:
A night that eats what an earlier night cooked. The earlier night cooks enough for both.

**Lock a meal**:
Fix one night's recipe so rebuilding or swapping other nights leaves it alone.

**Lock the plan**:
Accept the week. Locking builds the shopping list and the prep checklist.

**Swap**:
Replace one night's recipe with the next best one that still fits.

**Reason**:
A short sentence saying why the planner picked a meal.

### After the plan

**Shopping list**:
What to buy for a locked plan, grouped by store and then aisle.

**Skipped item**:
An ingredient the plan needs that is left off the list because the pantry covers it or it is a staple.

**Add it back**:
Put a skipped item on the list after all.

**Pantry**:
What the household already has at home.

**Use up first**:
A pantry item the household wants cooked soon. The planner favours recipes that use it.

**Prep task**:
A job done before the night of a meal, on the weekend or the night before.

**Rating**:
One member's verdict on one dinner: Loved it, It was OK, or Not again.

**Not again**:
A recipe the household never wants planned. One Not again rating sets it, and the recipes page can undo it.

**Rotation**:
The recipes a household marked as regulars. They come back sooner.
