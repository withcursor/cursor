# unblock-42 Slack PR cards

ROWS: CAPY-413, CAPY-452, CAPY-517.

Measured:
- `pnpm --filter @flotilla/server exec vitest run src/slack-pr/slack-pr.test.ts`: 1 test passed.
- `pnpm -r typecheck`: passed.

The test uses ephemeral Postgres plus scripted Slack/GitHub gateways. It proves cards are posted and updated on fixture GitHub events, Merge enables auto-merge through the gateway and updates the card, and merge/close sends the thread owner a Slack DM with the required follow-up sentence.

Unverified: live GitHub webhook event mapping and interactive Slack button payloads; no live vendor or paid API used.
