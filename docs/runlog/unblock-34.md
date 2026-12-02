# unblock-34 device execution

ROWS: CAPY-061, CAPY-091, CAPY-092, CAPY-232, CAPY-233, CAPY-244, CAPY-246, CAPY-490.

Measured:
- `pnpm --filter @flotilla/server exec vitest run src/device-plane/device-run-plane.test.ts`: 1 test passed.
- `cd apps/web && pnpm exec vitest run src/features/device-placement/device-placement.test.tsx`: 1 test passed.

The test uses ephemeral Postgres with real migrations and a fake `DeviceExecutor` seam. It proves a named-device subagent while its parent remains cloud, Captain cloud/device placement and sleeping-between-turns metadata, crew device/per-thread machine selection, no machine-estimate cost rows, SSE device-event streaming plus browser reply delivery, direct linked-folder/no-sandbox execution metadata with git identity read from device settings, a hard refusal of machine-estimate cost entries while token cost entries are allowed, free-only device policy without a paid connection, and waiting/reconnect resume state. Thread rows render `cloud`, the device name, or waiting-for-reconnect text.

Unverified: a real `flotilla-runner` process polling these device runs, browser rendering of the SSE feed beyond the tested response frame, process execution as the OS user on a physical device, and production cost-ledger integration. No live vendor or paid API was used.
