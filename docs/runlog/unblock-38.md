# unblock-38 desktop stream transfer

ROWS: CAPY-200, CAPY-215, CAPY-216, CAPY-436.

Measured:
- `pnpm --filter @flotilla/server exec vitest run src/machine-desktop/machine-desktop.test.ts src/machine-ux-network/machine-ux.test.ts`: 2 tests passed.
- `pnpm --filter @flotilla/web exec vitest run src/features/machine-desktop/machine-desktop.test.tsx src/features/machine-core/machine-core.test.tsx`: 4 tests passed.
- `pnpm -r typecheck`: passed.

The server test uses ephemeral Postgres and a fake machine driver. It proves the desktop session only accepts the license-approved external `wayvnc` binary, returns an authenticated websocket-stream ticket without publishing SSH, validates tickets, and copies files server-mediated between isolated machine workspaces. The web tests prove Ctrl+Shift+L opens an in-app browser tab and a machine Desktop iframe tab. The websocket proxy is implemented as an authenticated upgrade endpoint that validates the session and one-time ticket before bridging binary frames to the machine target.

Unverified: a real XFCE/Chrome graphical session, end-to-end VNC frame rendering, noVNC client integration, and live machine-to-machine performance. No live vendor or paid API used.
