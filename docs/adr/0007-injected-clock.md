# One injected clock

Every server-side "today" comes from `lib/clock.ts`. It returns the date in `APP_TIMEZONE` (default Australia/Sydney). When the server runs with `WT_TEST_CLOCK=1`, a `wt-today` cookie overrides it, which is how the browser tests pin "today" and move from planning day to dinner night. Without that variable the cookie is ignored; S6.5 proves it on a server started without it.

The planner takes dates as input and never reads a clock.
