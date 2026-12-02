# 208-02 isolation guards

GOAL: implement `assertSidecarIsolated` and narrow network-membership validation for exactly one matching labelled sidecar without weakening the default machine.

BRANCH: flotilla/208-02-isolation-guards
SCOPE: apps/server/src/machines/isolation.ts, apps/server/src/machines/machines.test.ts, apps/server/src/machines/machine-core.test.ts, docs/runlog/208-02.md, docs/plan/PARITY.md, docs/plan/PROGRESS.md, docs/plan/DECISIONS-LOG.md
OUT OF SCOPE: sidecar creation/lifecycle, host probing, thread API options.
SHAPES: use `SidecarInspectShape` / `AssertSidecarIsolated` from `@flotilla/core/compute/nestedContainers`.
DONE SIGNAL: failing tests first; focused machine tests pass, `pnpm -r typecheck` passes, `make check` passes, CI green, Devin Review clean, squash-merge into `flotilla/p1`.
DIFF BUDGET: 8 files.
ROWS: CAPY-208
