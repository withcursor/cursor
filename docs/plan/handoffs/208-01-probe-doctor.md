# 208-01 probe doctor

GOAL: implement the host nested-container capability probe and surface it in `flotilla doctor` as `nested-containers`.

BRANCH: flotilla/208-01-probe-doctor
SCOPE: apps/hostd/src/doctor/**, apps/hostd/src/flotilla-cli.ts, apps/hostd/src/doctor/doctor.test.ts, docs/runlog/208-01.md, docs/plan/PARITY.md, docs/plan/PROGRESS.md, docs/plan/DECISIONS-LOG.md
OUT OF SCOPE: server sidecar orchestration, behavior changes outside hostd doctor/probe, CAPY-208 ledger completion.
SHAPES: `NestedProbeInput`, `HostNestedCapability`, `probeNestedCapability`; doctor state pass/warn with exact fix text.
DONE SIGNAL: focused hostd tests pass, `pnpm -r typecheck` passes, `make check` passes, CI green, Devin Review clean, squash-merge into `flotilla/p1`.
DIFF BUDGET: 8 files.
ROWS: CAPY-208
