# unblock-43 Linear connector

ROWS: CAPY-416, CAPY-417, CAPY-418, CAPY-419.

Measured:
- `pnpm --filter @flotilla/server exec vitest run src/linear/linear.test.ts`: 1 test passed.
- `pnpm -r typecheck`: passed.

The test uses ephemeral Postgres and a scripted Linear API. It proves one Linear workspace per org connects through OAuth and a second workspace is refused, personal links store token references, signed issue delegation creates a 1:1 native thread session and reuses it for repeat delegation, routing uses team mapping then default project with a clear refusal otherwise, and Linear-origin threads resolve per-repo default branches.

Unverified: live Linear OAuth redirect, real webhook payload shape variations, and native agent execution after thread creation. No live vendor or paid API used.
