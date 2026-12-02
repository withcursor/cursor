# unblock-51 slack linear tails

ROWS: CAPY-483, CAPY-497.

Measured:
- `pnpm --filter @flotilla/server exec vitest run src/slack-tails/slack-tails.test.ts`: 1 test passed.
- `pnpm -r typecheck`: passed.

The test uses ephemeral Postgres, a fake thread creator and fake Slack unfurler. It proves Slack mention and Linear threads use org model defaults with personal overrides, clicking the status icon updates status, and Flotilla issue links unfurl with title and status.

Unverified: real Linear status interaction UX and live Slack `chat.unfurl` delivery. No live vendor or paid API used.
