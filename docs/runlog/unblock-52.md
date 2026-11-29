# unblock-52 unblock exit

ROWS: none.

Measured so far:
- Final ledger audit: 639 rows; 592 done, 1 blocked, 24 needs-human-login, 22 n-a, 0 pending.
- Remaining blocked row: CAPY-208 only.
- `pnpm -r typecheck`: `typecheck=0`.
- `make check`: `check=0`; server 122 test files / 447 passed + 1 skipped; web 46 files / 89 passed; lint completed warnings-only.
- compose health: `up -d --wait` reached healthy containers, `curl localhost:8080/healthz` printed `ok`, then the project was stopped with `down -v`.

This unit writes `docs/runlog/UNBLOCK-EXIT.md`, repairs ledger row formatting so all 639 rows are counted, and rewrites `docs/plan/PROGRESS.md` with rows by status, the full unit table, and next actions.

Unverified: live vendor/device/browser checks; they are grouped in `docs/runlog/UNBLOCK-EXIT.md`. No paid API used.
