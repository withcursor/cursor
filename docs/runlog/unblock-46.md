# unblock-46 phones builds control

ROWS: CAPY-265, CAPY-266, CAPY-267, CAPY-268, CAPY-269, CAPY-270.

Measured:
- `pnpm --filter @flotilla/server exec vitest run src/phone-builds/phone-builds.test.ts`: 1 test passed.
- `pnpm -r typecheck`: passed.

The test uses ephemeral Postgres, a fake provider and fake clock. It proves Expo/RN, native iOS and native Android builds create thread build rows; queued builds cancel after two hours; infrastructure failure retries once; iOS runner specs come from the provider; Home/Back/Rotate/Open URL controls and frames flow through the bridge; sessions end after 60 minutes; sleep preserves builds but wipes app data; exhausted shared slots show "Waiting for a phone"; and Android/iOS logs are readable.

Unverified: real Revyl runner capacity and mobile OS behavior, actual video transport, and production chat row rendering. No live vendor or paid API used.
