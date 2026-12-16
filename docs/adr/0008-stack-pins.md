# Version pins that differ from "latest"

Facts were confirmed from primary sources on 2026-12-15 and are recorded in `docs/research/stack-2026-12.md`.

- **TypeScript 6.0, not 7.0.** `eslint-config-next` 16.5.1 and `typescript-eslint` both require TypeScript below 6.1, and ESLint crashes on 7.0.2.
- **Playwright 1.64.1, not 1.66.** The Chromium build cached on the development machine belongs to 1.64.1. Using 1.66 would have needed a browser download.
- **Cache Components stay on.** `create-next-app` 16.5 enables `cacheComponents` and `partialPrefetching`. Every page here reads the session, so each renders inside one `<Suspense>` in its layout, and the Supabase client and the clock call `await io()` first so they run only at request time.
- **No browser Supabase client.** Sign-in and every write go through server code, so the browser helper the plan lists would be unused.
- **Native selects and checkboxes** instead of the Base UI ones, because server-action forms post them without client code.
