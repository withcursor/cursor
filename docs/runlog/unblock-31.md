# unblock-31 PR advanced

ROWS: CAPY-116, CAPY-121, CAPY-122, CAPY-124, CAPY-127.

Measured:

```text
pnpm --filter @flotilla/server exec vitest run src/pr-advanced/pr-advanced.test.ts src/pr-advanced/local-prs.test.ts
Test Files  2 passed (2)
Tests  6 passed (6)

pnpm --filter @flotilla/web exec vitest run src/features/pr-advanced/pr-advanced.test.tsx
Test Files  1 passed (1)
Tests  1 passed (1)

pnpm -r typecheck
Exit code: 0
```

The server fixture records gateway calls. It proves force merge carries the user identity and bypass flag only when permission exists; base-branch stacks are detected with a 2/3 position and merge only from bottom; fork checkout uses the fork remote while push targets an owned branch; labels add/remove through the gateway; Vercel, Cloudflare and generic deploy comments become Preview chips; local PR state supports Diff plus ready/draft/close/reopen/merge transitions. A Docker-backed Postgres test also creates a real temporary git repository, reads its actual diff, walks ready/draft/close/reopen, merges the head branch into main, and verifies the merged file contents.

Unverified: live GitHub/Vercel/Cloudflare behavior, live fork git remotes against GitHub, and a paired desktop device. The fixture gateway proves Flotilla's control flow and API contract, not vendor interoperability.
