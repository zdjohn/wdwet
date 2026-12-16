# Sign-in and setup

## Sub-features

- Magic-link sign-in. A new user lands on `/setup`, a set-up one on `/week`.
- Setup is a five-step wizard: Who's eating dinner?, Anything off the menu?, How much time on weeknights?, What do you like to cook?, Budget and shops. One step shows at a time with "Step N of 5", a progress bar and a purpose line. Only step 1 is required (at least one name). Steps 2 to 5 are optional: "Next" advances with nothing entered, and "Skip the rest and build my plan" (from step 2) submits with defaults. The last step ends in "Build my first plan". A blank budget is saved as null, meaning no budget. A submit error moves to the step that owns it.
- Edit everything later on `/family`: age, portion, usually cooks and kids' version per person, plus the family name and kitchen equipment.

## How to get to it (user POV)

Open `/login`, enter an email, open the link in the email. A new user sees step 1, "Who's eating dinner?". After "Build my first plan" they land on the check-in. "Family" in the navigation reopens the settings.

## Driving it with Playwright

- `signIn(page, freshEmail("x"))` for sign-in. The link comes from the mail catcher at `http://127.0.0.1:55424`.
- `addPerson` (name only), `addRule`, `goToStep`, `fillSettings`, `setMemberDetails` and `completeSetupInBrowser` in `tests/e2e/support/family.ts`. `goToStep(page, "rules")` clicks Next or Back until that step shows. `addPerson` works on step 1 and `/family`, `addRule` on step 2 and `/family`, `fillSettings` walks steps 3 and 5. `completeSetupInBrowser` sets ages, portions, cooks and kids' versions on `/family` after setup.
- Proof: `member-card` and `rule-chip` counts on `/family` after a reload, and rows in `members`, `dietary_rules`, `dinner_settings` and `households`.

## Gotchas

- A food rule only accepts a known tag (peanut, gluten, pork and so on) or an ingredient name. Anything else shows an inline error and saves nothing.
- Add forms clear themselves after a successful add and focus returns to the field. Wait for the field to be empty before typing the next one.
- Steps that are not showing are hidden with the `hidden` attribute, so their fields are not visible to Playwright until you go to the step, but their values still submit.
- The current step is the `aria-valuenow` of the "Setup progress" progressbar. Each step title is the page `h1` and takes focus when the step changes.
- A signed-out request to any page redirects to `/login`.
