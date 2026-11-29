# unblock-31 PR advanced

ROWS: CAPY-116, CAPY-121, CAPY-122, CAPY-124, CAPY-127.

Measured:

```text
pnpm --filter @flotilla/server exec vitest run src/pr-advanced/pr-advanced.test.ts
Test Files  1 passed (1)
Tests  5 passed (5)

pnpm --filter @flotilla/web exec vitest run src/features/pr-advanced/pr-advanced.test.tsx
Test Files  1 passed (1)
Tests  1 passed (1)

pnpm -r typecheck
Exit code: 0
```

The server fixture records gateway calls. It proves force merge carries the user identity and bypass flag only when permission exists; base-branch stacks are detected with a 2/3 position and merge only from bottom; fork checkout uses the fork remote while push targets an owned branch; labels add/remove through the gateway; Vercel, Cloudflare and generic deploy comments become Preview chips; local PR state supports Diff plus ready/draft/close/reopen/merge transitions.

Unverified: live GitHub/Vercel/Cloudflare behavior, real fork git remotes, and a paired desktop device. The fixture gateway proves Flotilla's control flow and API contract, not vendor interoperability.
