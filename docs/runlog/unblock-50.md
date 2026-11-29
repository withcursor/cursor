# unblock-50 desktop transfer

ROWS: CAPY-237, CAPY-238, CAPY-239, CAPY-242, CAPY-243.

Measured:
- `pnpm --filter @flotilla/server exec vitest run src/device-transfer/device-transfer.test.ts`: 1 test passed.
- `pnpm -r typecheck`: passed.

The test uses ephemeral Postgres, fake devices and a temporary real git repository. It proves cloud→device, device→cloud and device→device-via-cloud moves are represented; branch/commits/staged/unstaged/untracked files move; gitignored files, >2 MB untracked files and processes stay; mid-merge/rebase or other-machine use refuses movement; Personal/Shared/Always access rules behave as specified; and admins can list, rename and revoke devices.

Unverified: real desktop companion file copying and process enumeration. No live devices, vendor calls, or paid APIs used.
