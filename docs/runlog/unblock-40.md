# unblock-40 Slack commands

ROWS: CAPY-093, CAPY-408, CAPY-410, CAPY-411.

Measured:
- `pnpm --filter @flotilla/server exec vitest run src/slack-commands/slack-commands.test.ts`: 1 test passed.
- `pnpm --filter @flotilla/server typecheck`: passed.

The test uses ephemeral Postgres. It proves `captain=<name>` plus `!queue`/`!steer` records delivery in the requested mode, thread controls act on linked threads, directives populate project/folder/channel/title/model/reasoning/machine/captain fields, bang effort/web/new/queue/steer flags are applied, and unknown flags remain in the message text.

Unverified: live Slack slash-command UI formatting, real Captain execution after steering, and interactive Slack confirmation messages. No live vendor or paid API used.
