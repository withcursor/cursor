# unblock-41 Slack tools read

ROWS: CAPY-029, CAPY-412, CAPY-414, CAPY-516.

Measured:
- `pnpm --filter @flotilla/server exec vitest run src/slack-tools/slack-tools.test.ts`: 1 test passed.
- `pnpm -r typecheck`: passed.

The test uses ephemeral Postgres and a scripted Slack API mock. It proves Mermaid blocks are rendered to image uploads in the Slack thread, personal links store only token references, user-read mode refuses writes, private/DM reads require per-thread allow, and agent tools cover read/send with files/react/list/DM/wait/edit/delete while refusing edits to another user's message.

Unverified: live Slack rate limits and file upload binary handling; no live vendor or paid API used.
