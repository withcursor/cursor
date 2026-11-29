# unblock-39 Slack connector

ROWS: CAPY-406, CAPY-407, CAPY-409, CAPY-415, CAPY-515.

Measured:
- `pnpm --filter @flotilla/server exec vitest run src/slack/slack.test.ts`: 1 test passed.
- `pnpm --filter @flotilla/server typecheck`: passed.

The test uses ephemeral Postgres and a mock Slack API. It proves org-wide OAuth installation with a default project, channel-to-project routing, first and continuing signed mentions mapped to the same Slack thread, thread replies through `chat.postMessage`, configurable aside prefixes, admin-controlled thread links/confirmations, and bad-signature rejection.

Unverified: live Slack OAuth/app installation, socket mode/event delivery, real agent execution triggered by Slack, and Slack permission scopes. No live vendor or paid API used.
