# unblock-48 automation principal

ROWS: CAPY-167, CAPY-168.

Measured:
- `pnpm --filter @flotilla/server exec vitest run src/automation-principal/automation-principal.test.ts`: 1 test passed.
- `pnpm -r typecheck`: passed.

The test uses ephemeral Postgres. It proves automations can run as person or service-user principals, the principal is re-verified on every manual run, removing/offboarding the principal pauses the automation with a visible reason, project owners and shared-project org members can run automations, and non-members are refused.

Unverified: scheduled/webhook automation execution integration and real offboarding workflows beyond the persisted deleted/offboarded principal state.
