# Routes differ from the plan in three places

- `/week` is added. It shows this week's locked plan with a link to rate each dinner. The mockup navigation already calls it "This week".
- "Reviews" and "Send to online cart" are dropped from the interface. Both are out of scope for the MVP, and a dead link is worse than no link. The `reviews` table exists and is unused.
- `/auth/confirm` handles the magic link. It verifies the token and redirects on the server to `/week` or `/setup`.

`/tonight` takes an optional `?date=` so a dinner from earlier in the week can still be rated.
