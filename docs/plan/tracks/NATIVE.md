# NATIVE track: Flotilla native desktop app (Rust + GPUI), units native-01..22

Repo path after the first PR: `docs/plan/tracks/NATIVE.md`. Plan and research: `docs/plan/research/NATIVE-APP.md` (read it fully before any unit; its tokens table and wireframes W1..W6 are the UI spec). Ledger rows `NATIVE-001..022` live in `docs/plan/PARITY-NATIVE.md` (columns `id | name | status | unit | PR | test | note`; statuses `done`, `blocked`, `n-a`, `pending`). Unit `native-NN` closes row `NATIVE-0NN`.

## Shared rules for every unit
- Code lives in `apps/desktop/**` (Cargo workspace), docs in `docs/native/**`, `docs/runlog/native-NN.md`, handoff `docs/plan/handoffs/native-NN-<slug>.md` with a `ROWS:` line. No edits to `apps/server`, `apps/web`, `packages/**`, migrations, root `Makefile`/`package.json`/compose/`.env.example`/`README.md`, or any unblock-owned file. A missing server endpoint goes in `docs/native/NATIVE-GAPS.md` (what, why, suggested route), never a server edit.
- Check command: `make -C apps/desktop check` = `cargo fmt --check`, `cargo clippy -D warnings`, `cargo test --workspace`, `cargo deny check`, `scripts/ui-lint.sh`. Root `make check` must stay green and is run before each merge; it must not depend on Rust.
- Tests use `flotilla-fake` and fixtures only: no real model, key, login, network or server.
- UI units attach screenshots to the PR and `docs/native/qa/<unit>.png`. Capture recipe (decide in native-01, write `docs/native/SCREENSHOTS.md`): Xvfb + Mesa software Vulkan or GL (`WGPU_BACKEND`), then `import -window root`. If rendering fails after 3 attempts, use a deterministic layout dump plus tests and mark the row note `no GPU context`; never fake a screenshot.
- UI lint (`scripts/ui-lint.sh`, written in native-05): no colour literals outside `flotilla-ui-kit/src/tokens.rs`; no fully rounded corners; orange token used only through `Needs` components; no text under a screen title; failing the lint fails the check.
- Secrets: never log or persist tokens, cookies, typed credentials, frame bytes. A test greps logs and fixtures for sentinel secrets.
- Licenses: allow-list in `deny.toml` (Apache-2.0, MIT, BSD, ISC, Unicode, Zlib). Forbidden: any Zed crate not on the allow-list (`gpui`, `gpui_platform`, `gpui_macros`, `gpui_util`, `gpui_shared_string`, `gpui_wgpu`, `gpui_macos`, `gpui_apple`, `gpui_linux`, `gpui_windows`, `gpui_web`, `collections`, `sum_tree`, `refineable`, `scheduler`, `http_client`), plus AGPL/GPL/SSPL/BUSL anywhere. Read Zuse docs for ideas only; do not read or copy Zuse source.
- Diff budget per unit: at most 25 files and 1,500 lines excluding lockfile, fixtures, fonts.

## Units
| Unit | Row | Scope | Depends on | Done signal |
|---|---|---|---|---|
| native-01 | 001 | Workspace scaffold, GPUI pin (spike: gpui-component via crates.io vs git pin of Zed; record in `DECISIONS-LOG-NATIVE.md`), hello window behind `flotilla-ui-kit` facade, `deny.toml` + bans, `apps/desktop/Makefile`, `scripts/`, CI workflow if the Devin app may write `.github/workflows` (else document), `docs/native/README.md`, screenshot recipe | plan PR | `make -C apps/desktop check` green on Linux; a fixture crate pulling a banned crate makes `cargo deny` fail |
| native-02 | 002 | `flotilla-protocol`: serde types for Thread, Captain, Approval, Event kinds, Budget, Frame, Input, Digest; golden JSON fixtures written from the server's types and routes | 01 | round-trip tests; unknown event kinds are kept, not fatal |
| native-03 | 003 | `flotilla-client` (login with cookie and `x-flotilla-csrf`, REST, SSE with `Last-Event-ID` and `seq` dedupe, computer WebSocket with `flotilla-csrf-<token>` subprotocol, backoff) and `flotilla-fake` (scripted server) | 02 | tests: reconnect resumes after last seq; 401 raises SessionExpired; no secret in logs |
| native-04 | 004 | `flotilla-store`: reducers and selectors (needs-you derivation from open approvals, takeover requests, budget exceeded; thread rows; crews; budgets) | 02 | unit and property tests; selector snapshot tests |
| native-05 | 005 | `flotilla-ui-kit`: tokens exactly per NATIVE-APP.md section 7.1, theme, bundled fonts, primitives (Row, Button, Input shell, Divider, Meter, Glyph, Menu, Tooltip, Needs bar), `ui-gallery` binary, `scripts/ui-lint.sh`, contrast test | 01 | gallery screenshot; contrast test; lint fails on a planted violation |
| native-06 | 006 | App shell: window, titlebar, sidebar (Captains with faces, crew, Threads by project, bottom links), router, keyboard dispatcher, focus ring, empty/error states, fake data | 04, 05 | screenshot of shell; keyboard focus test |
| native-07 | 007 | Connect and sign-in, settings shell, keychain (`keyring`, 0600 file fallback), session-expired screen | 03, 06 | tests with fake server; screenshot |
| native-08 | 008 | **Needs-you inbox (W1)**: ranked list, inline actions to `/approvals/:id/answer`, triage keys j/k/Enter/a/x, quiet state | 04, 06 | screenshot equals W1 layout; action tests |
| native-09 | 009 | Captain view: crew rows, digest, notes read-only, Overview groups (Needs you / In progress / Pull requests) | 04, 06 | screenshot (W2 right pane) |
| native-10 | 010 | Transcript: virtualized list, Markdown, collapsed "Worked for" tool activity, subagent rows, status lines, evidence rows | 04, 06 | 10k-event scroll test; screenshot |
| native-11 | 011 | Composer: multi-line, `@` files, `/` commands, model + effort picker, queue/steer, Plan toggle, access level, image paste; IME and paste notes | 10 | tests; screenshot W2/W6 |
| native-12 | 012 | Approval and permission cards in the composer slot (W4); `kernel.denied` display; sensitive actions never saved as rules | 10, 11 | tests; screenshot |
| native-13 | 013 | Budget meter, usage view, raise-cap flow; cap is a hard stop; orange only when the cap needs you | 08 | tests; screenshot |
| native-14 | 014 | Context pane tabs: Diffs (W5), Files (read-only), PRs | 10 | screenshot; diff parsing tests |
| native-15 | 015 | **Computer view and takeover (W3)**: frames, 1280x800 input mapping, Take over / "I'm done", credential-request card, sentinel-secret log test | 03, 10 | fake-WS tests; screenshot |
| native-16 | 016 | OS notifications for new needs-you items, window title count, throttling | 08 | tests with a fake notifier |
| native-17 | 017 | Command palette (⌘K), shortcut reference, appearance (density), settings pages | 06 | tests; screenshot |
| native-18 | 018 | Accessibility: AccessKit roles and names on every control, keyboard-only walkthrough test, status doc | 08, 10, 11, 15 | test; `docs/native/ACCESSIBILITY.md` (honest "partial" status) |
| native-19 | 019 | `flotilla-desktop bench`: cold start, idle RSS, 10k-event scroll; report of measured vs target | 10 | `docs/native/PERF.md` with numbers labelled VM, software GPU |
| native-20 | 020 | Platform hardening: `doctor` command (Vulkan, Wayland/X11, GL fallback, env overrides), no-GPU screen, docs for Hyprland and fractional scale, Windows and macOS build checks (`unverified` if they cannot run) | 06 | `doctor` tests; `docs/native/PLATFORMS.md` |
| native-21 | 021 | Portable packaging: Linux tar.gz + `.desktop` + icon, Windows zip, macOS `.app` script (unsigned, `unverified`), `SHA256SUMS`; no codesign, no updater | 20 | package script test on Linux |
| native-22 | 022 | QA gallery: scripted fake-server run captures all 13 screens into `docs/native/qa/`, compared with wireframes W1..W6; `docs/native/CAPY-B2-MAP.md`; `docs/runlog/NATIVE-EXIT.md` | all | exit report lists measured, unverified, mehdi-to-do |

## Waves
1. 01, then 02 and 05 in parallel, then 03 and 04, then 06.
2. 07, 08, 09, 10 (up to 4 children at once).
3. 11, 13, 14, 15, then 12, 16, 17.
4. 18, 19, 20, then 21, then 22.
If a unit fails 3 attempts, mark the row `blocked` with a sharper cause and continue with units that do not depend on it.

