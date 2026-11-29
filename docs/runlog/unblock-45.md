# unblock-45 phones provider

ROWS: CAPY-261, CAPY-262, CAPY-263, CAPY-264, CAPY-271.

Measured:
- `pnpm --filter @flotilla/server exec vitest run src/phones/phones.test.ts`: 1 test passed.
- `pnpm -r typecheck`: passed.

The test uses ephemeral Postgres and a fake Revyl provider. It proves screen-only iOS/Android attachment, auto-connect on first use, admin approval for existing accounts, admin disconnect/toggles, provider-driven model validation, rejection of unknown models and disabled devices, and hourly platform-rate cost-ledger entries ($5.40/h iOS, $3.60/h Android defaults).

Unverified: real Revyl OAuth/API behavior, actual device screen streaming, and Pro+ plan gating beyond configurable pricing data. No live vendor or paid API used.
