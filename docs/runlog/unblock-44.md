# unblock-44 linear sync

ROWS: CAPY-420, CAPY-421, CAPY-494.

Measured:
- `pnpm --filter @flotilla/server exec vitest run src/linear-sync/linear-sync.test.ts`: 1 test passed.
- `pnpm -r typecheck`: passed.

The test uses ephemeral Postgres, a fake Linear API and fake Captain interruption/routing seams. It proves starting a Linear thread posts the session link, progress/plan/response updates become issue comments, stop webhooks interrupt the thread, and fresh mentions route through Captain using durable issue-thread mappings.

Unverified: live Linear webhook registration and production Linear comment formatting. No live vendor or paid API used.
