# unblock-22: PWA, push and docs

Rows: CAPY-440, CAPY-441, CAPY-442, CAPY-449, CAPY-511.

Measured with generated PWA fixtures, in-process docs routes, an ephemeral Postgres database and a local loopback mock push service. No browser vendor push service, Apple/TestFlight service or paid API was used.

Commands run:

```text
pnpm --filter @flotilla/web exec vitest run src/features/pwa/pwa.test.tsx
Test Files  1 passed (1)
Tests  2 passed (2)

pnpm --filter @flotilla/server exec vitest run src/push/push.test.ts src/docs-site/docs-site.test.ts
Test Files  2 passed (2)
Tests  6 passed (6)
```

Behavior proven:

- `manifest.webmanifest`, PNG icons and `sw.js` make the PWA installable in the fixture sense; the service worker handles `push` and `notificationclick`.
- The 390 px replacement shell renders the thread list, thread view and composer in one minmax-zero column with horizontal overflow hidden.
- Docs Markdown is returned through `<page>.md`, `?format=md` and `Accept: text/markdown`; HTML docs still render.
- A mention row and a failure row are scanned from Postgres and produce one signed encrypted Web Push per subscribed device. The test verifies the VAPID ES256 JWT shape/audience, RFC 8291 key-derivation vectors, `aes128gcm` encoding and decrypts the payload with the subscriber fixture private key.
- Theme is stored in `user_appearance_settings` and read back in a second request/session. A PNG project logo uploads and is served with its content type.

Unverified: delivery through real browser vendor push infrastructure, actual browser install prompts/TestFlight distribution, offline caching behavior, and rendering fidelity of the docs site's simplified Markdown subset.
