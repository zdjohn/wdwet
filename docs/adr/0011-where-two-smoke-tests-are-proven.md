# Where S2.4 and S5.3 are proven

Two smoke tests are not proven purely in the browser.

- **S2.4 (a setup action by direct POST with no session).** Next.js only runs a server action on a route that uses it, and those routes sit behind the proxy, which redirects a request with no session to `/login`. The browser test proves that redirect and that nothing is written. The check inside each action cannot be reached over HTTP while the proxy works, so a unit test calls every household action with no session and a database stand-in that fails on any touch.
- **S5.3 (a Loved it rating raises the score).** The score is not shown on any screen. The planner test proves the score rises, the row-mapping test proves saved ratings reach the planner, and S5.1 proves in the browser that ratings are saved.
