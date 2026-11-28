# NATIVE-EXIT: native desktop run

## Verdict

The native GPUI app is implemented as a thin client in `apps/desktop` and is ready for mehdi's end-to-end device review. It is not yet proven as a production signed-in multi-user client: live validation used the scripted fake server only, and macOS/Windows packaging, live screen readers, real vendor execution, and real OS notification delivery remain unverified.

## Final measured gates

Commands run from the final native branch:

```text
make -C apps/desktop check -> exit 0
root make check -> exit 2; 382 server tests passed, 1 skipped, 1 failed:
  src/compute-quota/compute-quota.test.ts "detects real host capacity shape"
  AssertionError: expected 0 to be greater than 0
  This is an existing server/environment failure outside native SCOPE; apps/server was not edited.
cargo deny check -> exit 0 (advisories ok, bans ok, licenses ok, sources ok)
cargo tree --prefix none | grep '^zed' -> exactly:
  zed-font-kit v0.14.1-zed
  zed-xim v0.4.0-zed
  Both are pinned GPUI transitive crates inside the documented native allow-list; no Zed editor GPL crate was present.
```

Known native measurements from `docs/runlog/native-18-21.md`:

```text
display=:0 wayland=missing xdg_runtime=missing software_vulkan=true
cold_start_ms=unverified-ui event_insert_10k_ms=3 VmRSS: 16904 kB platform=VM-software-GPU
package=/tmp/flotilla-dist-final/flotilla-linux-x86_64.tar.gz
```

All benchmark/platform numbers are VM/software-GPU measurements, not hardware results.

## Evidence index

- Real Xvfb screenshot gallery: `docs/native/qa/` (13 scripted screens plus native captures). Final command-palette capture: `docs/native/qa/native-palette.png`, mean `3929.24` (measured, nonblank).
- QA/capture recipe: `docs/native/SCREENSHOTS.md`.
- CAPY coverage map: `docs/native/CAPY-B2-MAP.md`.
- Native gaps: `docs/native/NATIVE-GAPS.md`.
- Runlogs: `docs/runlog/native-*.md`.

## Implemented native scope

- Rust workspace and GPUI shell, protocol types, HTTP client, store, fake server, UI kit, screens, computer client, desktop binary.
- Connect/sign-in/session persistence with owner-only fallback files and TLS warning rules for remote HTTP.
- Needs-you inbox, captain overview, transcript, interactive composer, approval cards, budget workflow, context tabs, computer takeover, notifications, typed command palette, settings, accessibility roles/labels, keyboard paths.
- Model selection uses `/api/v1/models/picker` when available; tests remain fake-only by design.
- Linux packaging script, doctor diagnostics, benchmark command, QA screenshot capture, license bans and checks.

## Accessibility/platform status

- Implemented: element ids on interactive rows, AccessKit roles and aria labels for nav/composer/palette/approval controls, keyboard-only shell navigation and approval number shortcuts.
- Unverified: live screen-reader output on Linux/macOS/Windows (`unverified (no screen-reader environment)`); mehdi can test with the platform screen reader while running `flotilla-desktop` against a local server.
- Verified on this VM: Linux Xvfb/software GL rendering. macOS and Windows builds are `unverified (no macOS/Windows runner)`.

## Supersedes / relationship to CAPY and SPEC

This native report supersedes the native-desktop portions of the CAPY B2 map only where `docs/native/CAPY-B2-MAP.md` cites a test and screenshot. It does not retire CAPY rows for tray, self-update, signing/notarization, split panes/windows, or device transfer. It does not amend `SPEC.md` or server/web parity documents.

## Scan results and process

- License gate: `cargo deny check` result is recorded above; Zed-editor GPL crates are banned by `deny.toml` and the final `cargo tree` grep count is recorded above.
- Secret handling: no secrets are intentionally printed or committed; fixtures use fake cookies/tokens only. A final grep scan of native files for common token material found only the intentional `SENTINEL_SECRET` test detector string in `flotilla-computer`; no credential values were found.
- Branch process: implementation PRs targeted `flotilla/p1` and were squash-merged. `main` was not touched; no branch was force-pushed or deleted.
- Direct pushes to `flotilla/p1`: none intentionally performed by this run. `git log origin/flotilla/p1 -- apps/desktop` showed squash commits labelled `(#152)` through `(#162)`, corresponding to PR merges rather than direct pushes.

## Remaining mehdi to-do list

1. Run the app on a real Linux/macOS/Windows device against a real self-hosted server and test sign-in, SSE resume, computer takeover, notifications, and model execution with a real catalog connection.
2. Validate screen-reader behavior with a real assistive technology session.
3. Decide whether to implement server support for image/binary attachment upload; documented in `docs/native/NATIVE-GAPS.md`.
4. Decide product scope for tray, self-update, signing/notarization, split panes/windows, and device transfer.
5. Perform real vendor/model testing. The unattended run correctly used fake-only tests and never used vendor keys.

## Readiness

Ready for device validation and product review; not ready to claim production parity. The correct next phase is live-device hardening driven by mehdi's measurements.
