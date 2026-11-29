# 208-04 proof ledger exit

GOAL: run real sidecar proof if sysbox can run in this VM, otherwise measure the sysbox blocker precisely; update the CAPY-208 ledger row and write the final exit report.

BRANCH: flotilla/208-04-proof-ledger-exit
SCOPE: docs/runlog/208-04.md, docs/runlog/CAPY-208-EXIT.md, docs/plan/PARITY.md, docs/plan/PROGRESS.md, docs/plan/DECISIONS-LOG.md, scripts or ledger validation only if `needs-human-live-check` is missing, fixture compose files used only for proof.
OUT OF SCOPE: new product behavior, relaxing isolation, installing anything on mehdi's machines.
DONE SIGNAL: section 5 verification evidence is recorded; `pnpm -r typecheck`, `make check`, compose `/healthz`, CI green, Devin Review clean, squash-merge into `flotilla/p1`.
DIFF BUDGET: 10 files.
ROWS: CAPY-208
