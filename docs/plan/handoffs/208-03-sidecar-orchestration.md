# 208-03 sidecar orchestration

GOAL: implement sidecar lifecycle, socket volume, `DOCKER_HOST`, budget split, cleanup/reaper, typed fallback, needs-you notice, and remove the dead rootless path.

BRANCH: flotilla/208-03-sidecar-orchestration
SCOPE: apps/server/src/machines/**, apps/server/src/thread-image/**, apps/server/src/runner/runner.ts, apps/server/src/routes/machine-core.route.ts, apps/server/src/db/migrations/0086_nested_containers.sql, deploy/thread.Dockerfile, docs/runlog/208-03.md, docs/plan/PARITY.md, docs/plan/PROGRESS.md, docs/plan/DECISIONS-LOG.md
OUT OF SCOPE: hostd doctor implementation details, real sysbox live proof, Kind/k3s implementation beyond documented caveats.
SHAPES: `NestedContainersMode`, `HostNestedCapability`, `SidecarSpec`; no privileged/rootless/host-sock fallback.
DONE SIGNAL: focused machine/thread-image tests pass, `pnpm -r typecheck` passes, `make check` passes, CI green, Devin Review clean, squash-merge into `flotilla/p1`.
DIFF BUDGET: 15 files.
ROWS: CAPY-208
