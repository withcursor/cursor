# unblock-36 BYOM transfer and installers

ROWS: CAPY-051, CAPY-251, CAPY-277.

Measured:
- `pnpm --filter @flotilla/server exec vitest run src/byom/byom.test.ts`: 1 test passed.
- `cd apps/runner && pnpm test`: 3 tests passed.
- `pnpm -r typecheck`: passed.

The transfer test uses ephemeral Postgres and a mocked process executor. It proves a background transfer submits `rsync -az -e ssh source:/path target:/path`, records completion, writes a canonical thread event, and wakes the owning thread by returning it to `queued`. The installer tests execute `install.sh` only in dry-run mode and static-check `install.ps1`; neither installer mutates a real system. The Drive-copy test uses a real tar file and temporary home directory and proves the copy is unpacked once and later Drive edits do not appear.

Unverified: real sshd/rsync network transfer, real Windows PowerShell execution/admin detection, and production transfer execution on remote machines. No live vendor or paid API used.
