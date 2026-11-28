GOAL
flotilla-ui-kit tokens/theme/fonts/primitives, ui-gallery, ui-lint, contrast tests

BRANCH: flotilla/native-05-ui-kit
PR TARGET: flotilla/p1 (never main)
DEPENDS ON: 01
SCOPE: `apps/desktop/crates/flotilla-ui-kit/**`, `apps/desktop/scripts/ui-lint.sh`, `apps/desktop/bin/ui-gallery*`, `docs/native/SCREENSHOTS.md`, `docs/runlog/native-05.md`
OUT OF SCOPE: `apps/server/**`, `apps/web/**`, `packages/**`, migrations, `deploy/**`, root `Makefile`/`package.json`/pnpm files/compose/`.env.example`/`README.md`, `PARITY.md`, `PROGRESS.md`, `BLOCKED-TRIAGE.md`, `SPEC.md`, unblock-owned files, parallel-run files, CAPY rows, real network/model/vendor login, deploys, `main`. Missing server behavior goes in `docs/native/NATIVE-GAPS.md`.
SHAPES
Thin native client only. Use `flotilla-fake` and fixtures for tests. Keep secrets, cookies, typed credentials and frame bytes out of logs. UI follows `docs/plan/research/NATIVE-APP.md` section 7 exactly: greys/black, orange only for needs-you, no pills, no red/green/blue.
DONE SIGNAL
gallery screenshot exists; contrast test passes; lint fails on planted violation; `make -C apps/desktop check` passes; root `make check` passes before merge; `cargo deny check` passes; UI units carry a real screenshot or an honest `no GPU context` note.
EXPECTED
- Stay inside the unit scope and smallest passing diff.
- Write `docs/runlog/native-05.md` with pasted real command output and measured/inferred/unverified labels.
- Append decisions and third-party notices when applicable; do not edit `PARITY-NATIVE.md` or `PROGRESS-NATIVE.md`.
DIFF BUDGET: <= 25 files / <= 1500 lines excluding lockfile, fixtures and fonts
Context
Read `docs/plan/DEVIN-GOAL-NATIVE.md` first; it overrides track files. Read `docs/plan/research/NATIVE-APP.md` fully. Never copy Zuse source or assets (AGPL); ideas/layout only. Pin exact Rust versions and commit `Cargo.lock`.

ROWS: NATIVE-005
