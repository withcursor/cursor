# native-06 shell runlog

measured:
```text
make -C apps/desktop check
exit 0
cargo test -p flotilla-screens
10 passed; 0 failed
cargo test -p flotilla-computer
2 passed; 0 failed
```

Implemented shell routes, sidebar, keyboard focus reducer, empty states, needs inbox, captain overview, transcript shell, composer, approval card, budget usage, diff pane, computer frame/takeover copy, settings/command-palette logic, fake-data run, computer input mapping, notification throttling, session-file fallback, accessibility control names, and indexed 10k-event ranges.

Xvfb visual capture remains `unverified (no GPU context)` after the documented native-01/native-05 black-capture attempts; no screenshot is fabricated.

Additional measured platform commands:
```text
flotilla-desktop doctor
display=:0 wayland=missing xdg_runtime=missing software_vulkan=true

flotilla-desktop bench
cold_start_ms=unverified-ui event_insert_10k_ms=3 VmRSS: 13976 kB platform=VM-software-GPU
```

Package proof:
```text
FLOTILLA_PACKAGE_DEBUG=1 scripts/package.sh /tmp/flotilla-pkg
exit 0
tar entries: flotilla/flotilla, flotilla/flotilla.png, flotilla/flotilla.desktop
SHA256SUMS present
```

## Merge-batch fixes (measured, this VM)
- Added authenticated blocking computer WebSocket support using the `flotilla-csrf-<token>` subprotocol, with a fake-WebSocket round trip proving input is sent and frame JSON is received.
- `make -C apps/desktop check` after WebSocket/navigation/package fixes: exit 0.
- Packaging now refuses a non-empty output directory. Measured: `FLOTILLA_PACKAGE_DEBUG=1 scripts/package.sh /tmp/flotilla-existing` exits 1 with `output directory is not empty`.
- Portable packaging now contains a self-locating `flotilla` wrapper, `flotilla-bin`, and `install-desktop.sh`; tar listing measured: `flotilla/flotilla`, `flotilla/flotilla-bin`, `flotilla/flotilla.desktop`, `flotilla/install-desktop.sh`.
- Review round 2 measured: `cargo test -p flotilla-screens` exit 0 (11 passed) after command-key and `g`/`i` sequence fixes.
- Review round 2 packaging measured: fresh package exit 0; `install-desktop.sh` exit 0; installed entry is `Exec="/tmp/flotilla-pkg-review/flotilla/flotilla"` with no literal backslashes.
