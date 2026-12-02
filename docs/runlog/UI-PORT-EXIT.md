# UI port exit verification

Measured on mehdi's Arch laptop on 2026-12-01 (+05). Branch: `flotilla/ui-port`; base: `flotilla/setup-smooth` (`22a6f3c`). Nothing was pushed.

## Commits

- `74d3dac` — `ui-port: 00 ignore local artifacts`
- `7b94593` — `ui-port: 01 tokens`
- `5704ca5` — `ui-port: 02 shell`
- `a872645` — `ui-port: 03 workspace thread`
- `62ad498` — `ui-port: 04 needs inbox`
- `cb80fca` — `ui-port: 05 new thread`
- `66c217a` — `ui-port: 06 settings welcome`
- `6c7cd09` — `ui-port: 07 desktop tokens`
- `ui-port: 08 release proof` — this commit: release-proof fixes, screenshots, and this report

## Release proof results

1. `make check` — **pass**, exit `0`.
   - web: 48 files, 95 tests passed
   - server: 122 files, 455 tests passed, 1 skipped
   - other measured packages: gate 6/6, hostd 22/22, core 30/30, adapter-host 3/3, adapter-claude-code 8/8, adapter-codex 7/7, adapter-fake 3/3, adapter-generic-cli 4/4, adapter-gemini 4/4
   - server test duration reported by vitest: 325.38s
   - lint completed with pre-existing warnings and 0 errors
2. Desktop — **pass**.
   - `~/.cargo/bin/cargo test -j 4` from `apps/desktop`: exit `0`, 38 tests passed, 0 failed
   - `~/.cargo/bin/cargo build --release -j 4`: exit `0`; binary present at `apps/desktop/target/release/flotilla-desktop` (45 MiB)
   - release build emits one existing `unused import: PathBuf` warning in `flotilla-desktop/src/main.rs`
3. Compose startup — **pass**.
   - `docker compose down` (without `-v`): exit `0`
   - `time ./flotilla up`: exit `0`, printed `Flotilla is ready: http://localhost:8080 (opened in your browser)`
   - measured `real 0m14.628s` (`user 0m0.205s`, `sys 0m0.118s`)
   - after startup: `/api/v1/auth/me` returned 200 and `/api/v1/threads` returned 200 with 7 rows using the local session
4. Playwright screenshots at 1440x900 — **pass**. The real app was served by the locally built `flotilla-server:dev` image at `http://localhost:8080`.
   - `docs/runlog/ui-port/workspace.png`
   - `docs/runlog/ui-port/thread-diff.png`
   - `docs/runlog/ui-port/needs-you.png`
   - `docs/runlog/ui-port/new-thread.png`
   - `docs/runlog/ui-port/settings-agents.png`
   - `docs/runlog/ui-port/welcome.png`
   - `docs/runlog/ui-port/threads-list.png` (extra existing index screen, not one of the six mockup screens)
   - `docs/runlog/ui-port/all.png` contact sheet
   - `docs/runlog/ui-port/comparison.png` side-by-side mockup comparison sheet
5. Click-through smoke — **pass**. Playwright started a fake-agent thread, observed its `Hello` output, opened the branch diff containing `CONTRIBUTING.md`, answered a budget approval, toggled a notification setting, and finished with `smoke no console errors`; script exit `0`.
6. Desktop screenshot — **pass**: `docs/runlog/ui-port/desktop.png` was captured from the release binary.
7. Secret scan — **pass**. Final command produced no matches:
   `git diff flotilla/setup-smooth..HEAD | grep -iE '(api[_-]?key|secret|token|password)\s*[:=]\s*["\x27][^"\x27]{8,}'`
8. This report — committed as `docs/runlog/UI-PORT-EXIT.md`.

## Proof data and environment decisions

- The compose stack was pointed at the locally built `flotilla-server:dev` through the untracked local `.env`; the pulled `main` image did not contain this branch's UI.
- No paid model or subscription was used. Threads used the existing fake adapter and fake models.
- The diff proof used the real project mirror and the pre-existing `octocat/Hello-World` `test` branch. It is a real branch diff through `/threads/:id/diff`, but it was not authored by the fake agent because the fake fixture does not create git commits.
- The budget proof used a real open budget approval produced by a fake thread with a tiny cap. Repeated proof runs create additional proof threads in the preserved local database.
- The first-run screenshot used an isolated empty local fixture session so the real empty-account state could be captured without deleting the proof owner's data.
- Playwright used the already-installed `playwright` package with system `/usr/bin/chromium`; no dependency was added.
- `threads-list.png` is extra evidence for the existing `/threads` index. The mockup's "workspace" screen maps to the three-pane conversation/fleet view, so `workspace.png` captures that thread workspace instead.
- `apps/server/src/routes/read.route.ts` gained the thread diff endpoint because the ported thread review pane needed real branch patches. During proof hardening, an unavailable/not-yet-published diff was changed to a successful empty patch read model rather than a routine 409 that the browser logs as a console error.
- The web review pane is shown only when a real PR/diff artifact exists; otherwise thread routes keep the fleet overview. This uses CSS `:has()` to avoid a parallel client state channel.
- Device-run detection now reads the existing `/device-runs` collection instead of calling a per-thread endpoint whose normal empty state is 404.

## Design decisions

- No code was copied from `ui-ref/` or `~/dev/capyui`; the port follows the mockup and existing app architecture.
- No new dependencies were added.
- Mockup sample data was not ported. Sparse screens (especially settings) reflect the real local data set.
- Orange is reserved for needs-you/budget-decision states. No pill badges or dot-matrix numerals were added.
- Vendor sign-in is represented honestly as installed-agent credential checks/commands because the backend does not expose real OAuth sign-in flows for those providers.
- Desktop work was limited to tokens, shared primitives, and restyling; no GPUI layout rewrite was attempted.

## Skipped or unverified

- Real Claude Code/Codex vendor authentication and paid-model behavior.
- Real GitHub push, PR creation, checks, and webhook behavior.
- Desktop live-server interaction beyond the release-binary visual screenshot.
- HiDPI/mobile layouts; proof viewport was the required 1440x900.
- One intermediate `make check` run executed concurrently with a Docker image build and failed in unrelated load-sensitive BYOM/dependency-reader tests. The final no-load rerun above passed cleanly.
