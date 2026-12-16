# Release locally, not to Vercel

The build plan says the app is finished when it is deployed to Vercel production. The user decided this build stays on a local stack: no Vercel deploy, no hosted Supabase, no git remote. Smoke test S6.5 ("sign in and build a plan on production") therefore runs against `next build` plus `next start` on port 3212 with local Supabase and the real clock. The steps to deploy for real are a script the user runs, `scripts/deploy-wizard.sh`.

## Consequences

Nothing has been proven on Vercel or hosted Supabase. The wizard's steps are unverified until someone runs them.
