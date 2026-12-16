# Sign-in and setup

## Sub-features

- Magic-link sign-in. A new user lands on `/setup`, a set-up one on `/week`.
- Add and remove people, add and remove food rules, set weeknight times, budget, shop day, stores and cuisines.
- Edit all of it later on `/family`, plus the family name and kitchen equipment.

## How to get to it (user POV)

Open `/login`, enter an email, open the link in the email. A new user sees "Set up your family". After "Build my first plan" they land on the check-in. "Family" in the navigation reopens the settings.

## Driving it with Playwright

- `signIn(page, freshEmail("x"))` for sign-in. The link comes from the mail catcher at `http://127.0.0.1:55424`.
- `addPerson`, `addRule`, `fillSettings` and `completeSetupInBrowser` in `tests/e2e/support/family.ts`.
- Proof: `member-card` and `rule-chip` counts on `/family` after a reload, and rows in `members`, `dietary_rules`, `dinner_settings` and `households`.

## Gotchas

- A food rule only accepts a known tag (peanut, gluten, pork and so on) or an ingredient name. Anything else shows an inline error and saves nothing.
- Add forms clear themselves after a successful add. Wait for the field to be empty before typing the next one.
- A signed-out request to any page redirects to `/login`.
