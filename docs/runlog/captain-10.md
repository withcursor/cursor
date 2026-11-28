# captain-10 audit

## Claims

measured:
- `AgentAuditService.record` writes append-only rows for tool/action decisions with owner, thread, run, tool, scrubbed target, classification, decision, approval id and detail.
- Captain-04 action-gate decisions already insert into the same seam table; this unit exposes typed listing and the API.
- There is no update or delete API; a mutation-shaped invalid decision is rejected before insert in the regression test.
- `GET /api/v1/audit` lists the signed-in owner's rows with optional thread filter and displays retention as `not implemented`.
- `#/audit` renders a greys/black table with user, thread, tool, target, classification, decision and time; only `ask` rows use orange attention styling.

## Test output

```text
$ pnpm --filter @flotilla/server exec vitest run src/agent-audit/agent-audit.test.ts
Tests  2 passed (2)

$ pnpm --filter @flotilla/web exec vitest run src/features/agent-audit/agent-audit.test.tsx
Tests  1 passed (1)

$ pnpm -r typecheck
exit 0
```

## Unverified

- Retention deletion worker: not implemented (outside this unit budget); the API and page explicitly report that state.
