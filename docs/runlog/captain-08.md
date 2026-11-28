# captain-08 fencing

## Claims

measured:
- `fenceSource` exposes a typed inventory covering `web.fetch`, `page.snapshot`, `email.fixture`, `ci.log`, `pr.body`, `issue.body`, `crew.report`, and `crew.title`.
- Fences use `<untrusted source=... id=<random nonce>>`; separate calls produce different nonces.
- Embedded exact nonce-shaped closers are stripped, so injection remains data and cannot close its own fence.
- Research `web.fetch` already used `fenceUntrusted` from captain-05; this unit adds regression coverage rather than changing that path.
- CI failure wake prompts fence the raw log as `ci.log`.
- Captain wake prompts fence crew titles as `crew.title`.
- Fixture email/page content is fenced indirectly only when fetched through research/browser snapshot paths; direct fixture transport is test infrastructure, not model-facing text.

## Test output

```text
$ pnpm --filter @flotilla/server exec vitest run src/fencing/fencing.test.ts src/captain/scheduler/scheduler.test.ts src/github/github.test.ts
Tests  15 passed (15)

$ pnpm -r typecheck
exit 0
```

## Skipped/not applicable

- No open unblock PR held these files at implementation time.
- PR/issue body prompt ingestion is not yet a Captain prompt path in the merged codebase; marked not applicable here.
