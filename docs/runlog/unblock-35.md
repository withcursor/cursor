# unblock-35 device resilience

ROWS: CAPY-234, CAPY-235, CAPY-236, CAPY-240, CAPY-245.

Measured:
- `pnpm --filter @flotilla/server exec vitest run src/device-resilience/device-resilience.test.ts`: 1 test passed.
- `cd apps/runner && pnpm test`: 2 tests passed.

The server test uses ephemeral Postgres and real migrations. It proves queued device runs wait while offline, resume within 24 hours, fail with `device offline for more than 24 hours` after the deadline, upload checkpoint bundles only when `cloudCheckpoints` is enabled, move offline work to cloud with the latest checkpoint restoration seam when enabled, and import explicit-opt-in Claude Code/Codex history fixtures as threads with user/agent messages.

The runner test uses a local mock server, real child processes and a real git repository. It proves `systemd-inhibit` is spawned before the agent and killed afterward, automatic post-run checkpoint upload includes tracked diffs and untracked file contents, and Claude history JSONL is read locally before an explicit local-only import request.

Unverified: real macOS `caffeinate`/lid/power behavior, physical device sleep/wake timing, production checkpoint restoration into a pool machine filesystem, and runner polling of device-run jobs. No live vendor or paid API was used.
