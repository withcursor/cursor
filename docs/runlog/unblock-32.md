# unblock-32 visual check

ROWS: CAPY-147.

Measured:

```text
pnpm --filter @flotilla/server exec vitest run src/visual-check/visual-check.test.ts
Test Files  1 passed (1)
Tests  2 passed (2)
```

The test starts a local fixture app through the thread-image machine seam, clicks a button with real Playwright/system Chrome, verifies the resulting text, records a non-empty screenshot and video, attaches both artifacts to the fixture PR gateway, and persists the visual-check run in ephemeral Postgres after real migrations. The mobile path uses the fake cloud-phone seam and attaches its screenshot/video fixture artifacts.

`playwright-core` is Apache-2.0. The test installs Playwright's small ffmpeg helper into the Playwright cache before recording video.

Unverified: live GitHub asset upload/comment rendering, a real pooled thread-machine app process, and a real cloud-phone vendor. The fixture proves the service orchestration and browser/mobile seams without claiming live vendor behavior.
