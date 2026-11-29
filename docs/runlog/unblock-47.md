# unblock-47 automation vendor triggers

ROWS: CAPY-156, CAPY-157, CAPY-158, CAPY-174.

Measured:
- `pnpm --filter @flotilla/server exec vitest run src/automation-triggers/automation-triggers.test.ts`: 1 test passed.
- `pnpm -r typecheck`: passed.

The test uses ephemeral Postgres, a fake automation runner and poster. It proves Slack messages group into bursts bounded by a 1–300 second window, 20 messages and 100 KB with one run per burst; reactions trigger; Linear issue-created/status-changed/cycle-ended events honor team and label filters; quiet posts pass the quiet flag; matching patterns filter Slack/reaction/webhook triggers; and descriptions remain editable.

Unverified: live Slack/Linear webhook subscription registration and real automation run scheduling integration. No live vendor or paid API used.
