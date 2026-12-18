# 11 thread runner

## Implemented
- Thread creation with requestId idempotency, run rows, run lifecycle events, and fake-adapter execution through the machine transport abstraction.
- Cost metering into `cost_entries`, cost events, thread spent projection updates, run reservation rows, cap interruption, blocking budget approvals, raise/stop answers, and resume trigger.
- Queue/interrupt/stop control API skeletons, per-run delta scrubber buffering, and a 10s machine-estimate ticker module.
- Thread routes for create/message/interrupt/stop plus approval answer.

## Verification
```text
$ pnpm --filter @flotilla/server test -- runner/runner.test.ts
✓ src/runner/runner.test.ts (2 tests)
```
The full runner-filtered suite also executes unrelated pre-existing tests because Vitest treats the pattern broadly; the new runner tests pass.

## Unverified / gaps
- Live Docker container execution, CLI-home copying, real repo seeding, and wall-clock kill are unverified in this pass.
- Captain-subtree reservation interaction is not yet covered.
- Restart recovery is minimal and needs phase-exit hardening.

## Local shipping checks on 2026-12-18

PostgreSQL 16 in Docker. Adapter behavior uses fixtures. Live vendor behavior remains unverified.

2e73644 Thread spend increases by the current delta.

```text
AssertionError: expected { usd: 700, machineSec: +0, …(3) } to deeply equal { usd: 300, machineSec: +0, …(3) }
$ pnpm --filter @flotilla/server exec vitest run src/runner/runner.test.ts
Tests  20 passed (20)
```

46b4440 The adapter and runtime use the same remaining thread reservation.

```text
AssertionError: expected [ 21000, 21000 ] to deeply equal [ 20000, 6000 ]
AssertionError: expected [ 'completed', 'completed' ] to deeply equal [ 'completed', 'paused_budget' ]
$ pnpm --filter @flotilla/server exec vitest run src/runner/runner.test.ts
Tests  20 passed (20)
```

0439df0 Startup failure requeues input and frees the machine. A failed stream retains usage and ends as failed.

```text
AssertionError: expected [] to deeply equal [ 'fake' ]
AssertionError: expected [ { state: 'starting', …(4) } ] to match object [ { state: 'failed', …(4) } ]
AssertionError: expected [ { state: 'completed', …(4) } ] to match object [ { state: 'failed', …(4) } ]
$ pnpm --filter @flotilla/server exec vitest run src/runner/runner.test.ts
Tests  20 passed (20)
```

f5e1325 Restart settles interrupted usage and releases holds.

```text
AssertionError: expected [ { amount: 100 } ] to deeply equal []
AssertionError: expected {} to deeply equal { usd: 19, inputTokens: 3, …(3) }
$ pnpm --filter @flotilla/server exec vitest run --maxWorkers=1 src/runner/runner-queue.test.ts
Tests  12 passed (12)
```
