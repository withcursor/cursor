# CAPY B2 native coverage map

The native run does not edit CAPY rows. This map records which blocked B2 rows the native desktop app covers and which remain open.

| row | native status | evidence | remaining cause |
|---|---|---|---|
| CAPY-227 desktop shell | partially covered | 13-screen fake gallery in `docs/native/qa/`; GPUI shell on `flotilla/p1` | real-device validation, updater/signing |
| CAPY-237 computer view | partially covered | `computer.png`, `takeover.png`; fake-WebSocket and input-mapping tests | live server/device validation |
| CAPY-238 native input takeover | partially covered | takeover toggle and 1280x800 input mapping tests | live pointer/keyboard validation |
| CAPY-239 credential handling | partially covered | credential warning copy and sentinel-secret tests | live secrets-store validation |
| CAPY-241 tray app | not covered | none | tray intentionally remains outside v1 |
| CAPY-242 OS packaging | partially covered | `apps/desktop/scripts/package.sh`; Linux tar+SHA256SUMS | signing, notarization, Windows/macOS packages |
| CAPY-243 updater | not covered | none | updater not implemented |
| CAPY-247 multi-window/split panes | not covered | none | multi-window UI not implemented |
| CAPY-248 device transfer | not covered | native client uses existing server APIs | device transfer UX/server flow not implemented |
| CAPY-489 native desktop notifications | partially covered | throttled system-notification requests and window title count | OS notification permission validation on real desktops |
| CAPY-491 desktop accessibility | partially covered | AccessKit roles/names on primary controls; keyboard-only paths; `docs/native/ACCESSIBILITY.md` | live screen-reader audit |
