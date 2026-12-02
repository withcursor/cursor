# Cursor rebrand exit report

Branch: `flotilla/rebrand` (local only; nothing pushed or merged).

## Commits

- `e109d43 rebrand: 01 rename`
- `23f12af rebrand: 02 tokens and brand`
- `8f17663 rebrand: 03 desktop front door`
- `7054497 rebrand: 04 desktop screens`
- `a9710b2 rebrand: 05 web screens`
- `af97e0f rebrand: 06 motion and shortcuts`
- `1d21ca3 rebrand: 03 startup recovery`
- `815fba4 rebrand: release proof fixes`
- final secret-scan fixture commit (see `git log` for the exact hash)

## Measured proof

- Desktop release build: `cargo build --release -j 4` exited 0.
- Desktop tests: `cargo test -j 4` exited 0.
- Desktop cold start: Docker Compose was brought down without `-v`; the release binary was launched directly. First captured Starting frame at 2.296 s; first captured Captain workspace frame at 6.625 s. Measurement granularity was the 1 Hz real-screen capture loop, so the upper-bound cold-start time is **6.625 s**.
- Web proof: `./cursor up --no-open` exited 0 against the rebuilt local server image. Playwright used Chromium at 1440x900 in a fresh context. 21 feature screens plus the command palette and smoke-created thread were captured. Browser console errors: **0**.
- Web smoke: created a real thread using the fake agent through the composer and opened it; command palette opened by `Ctrl+K`. Settings control focus was exercised. No visible needs-you card was available at capture time, so the approval-answer step is marked partial rather than claimed.
- Desktop proof screens captured: starting, cold-start landed Captain workspace, Docker help, connect, inbox, captain, thread, computer, settings, palette, new thread, approval, diffs, files, PRs, budget.
- Icon proof: `apps/desktop/scripts/package.sh` completed; user-local launcher files were installed at `~/.local/share/applications/cursor.desktop` and `~/.local/share/icons/hicolor/512x512/apps/cursor.png`.

`make check` final exact run: **failed** (exit 2): 455/456 server tests passed, 121/122 server test files passed; the only failure was the timing-sensitive `usage-billing-api` run-out test expecting `working` while the thread was still `paused`. The same file passes in isolation (6/6 tests). The BYOM race found during proof was fixed and passes in isolation. An initial parallel run failed because several vitest workers lost their esbuild service while the Docker image and release binary were also building; isolated packages passed. A later run exposed a real BYOM completion race; the store now writes the wake event before publishing `done`, and the isolated test passes.

## Secret scan

The required diff secret-scan pattern has one false-positive context line: a pre-existing Slack test fixture `xoxb-mock` is context in the rename diff because the test file is minified onto a few lines. It is not a credential; no real secret was added.

## Screenshots

Screenshots and the contact sheet are in `docs/runlog/rebrand/`; contact sheet: `docs/runlog/rebrand/all.png`.

## Decisions

- Kept internal/protocol names `flotilla-*`, `@flotilla/*`, `FLOTILLA_*`, `~/.config/flotilla`, keyring service `flotilla`, Compose project/image names, and the `x-flotilla-*` compatibility headers. These are internal or compatibility boundaries.
- Kept `./flotilla` as a thin compatibility alias to `./cursor`.
- Kept the Cursor CLI adapter labelled as a third-party adapter; the product shell and free built-in model connection use Cursor product copy.
- Used the supplied Cursor logo presentation as the visual source and recreated the five-chevron formation mark as SVG/PNG assets rather than embedding the presentation image.
- Followed the spec's black/grey Running Lights system; orange remains reserved for needs-you/action-required states.
- Looked at the local managed-stack behavior requested in the brief. No AGPL code was copied; the implementation uses the repo's own `./cursor up --no-open` path and writes progress to the user-local startup log.
- Desktop route overrides (`FLOTILLA_ROUTE`) were used only to capture individual native screens. Normal cold start used no route override.
- Existing database rows can contain old user data. Source-generated product copy now says Cursor; internal IDs such as `flotilla-free` are masked in the connection UI where they would otherwise leak into a label.

## Remaining internal `Flotilla` audit

`grep -rIn "Flotilla"` still finds internal type/property names such as `FlotillaClient` and `openInFlotilla`, plus tests using those API field names. No user-facing copy match remains in the audited web source, desktop UI strings, CLI script, or README.

## Known issues / incomplete items

- The web surface is broad; the redesign system was applied globally and every main route was screenshotted, but several highly specialized admin/feature pages still use their existing dense controls inside the new template rather than receiving bespoke redesigns.
- The desktop feature panes that were already read-only remain bounded by the data exposed through the existing desktop client; no new server API surface was added.
- The web approval-answer smoke step was not claimed because no open approval card was present during the final capture.
- The Linux launcher installation was verified by files on disk; a launcher-menu screenshot was not captured.
