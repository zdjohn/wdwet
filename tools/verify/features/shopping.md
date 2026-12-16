# Shopping and prep

## Sub-features

- Shopping list for the locked plan, grouped by store and then aisle, in whole packs.
- Tick an item. Skipped items (in the pantry, or staples) with "Add it back".
- Prep checklist: weekend and night-before tasks, each tickable.

## How to get to it (user POV)

Locking the plan opens `/shopping`. "Shopping" and "Prep" are in the navigation.

## Driving it with Playwright

- Items are `shopping-item` with `data-name`, inside `aisle-group` (`data-aisle`) inside `store-section` (`data-store`).
- Skipped items are `skipped-item`. The button is named `Add it back: <ingredient>`.
- Prep tasks are `prep-task` inside `prep-group` (`data-due`, `data-timing`).
- Proof: `shopping_items` and `prep_tasks` rows for the household.

## Gotchas

- With no locked plan, both pages show an empty state with a link to the plan.
- To see a pantry skip, add the ingredient on the check-in with an amount that covers the week (for example 5000 g of jasmine rice) before building.
- Not every plan has prep tasks. Ask for a dish that needs prep in the check-in requests, such as butter chicken or tagine.
