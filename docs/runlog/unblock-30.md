# unblock-30 dictation

ROWS: CAPY-011.

Measured:

```text
pnpm --filter @flotilla/server exec vitest run src/dictation/dictation.test.ts
Test Files  1 passed (1)
Tests  1 passed (1)

pnpm --filter @flotilla/web exec vitest run src/features/dictation/dictation.test.tsx
Test Files  1 passed (1)
Tests  2 passed (2)

pnpm -r typecheck
Exit code: 0
```

The web fixture injects a fake clock and fake STT provider. It proves microphone audio is handed to the provider interface, returned text is inserted at the composer caret, the insertion auto-accepts at exactly ten minutes, and Undo removes the insertion while it is still pending. The composer renders a Dictate mic control wired to `/api/v1/dictation/transcribe`.

Unverified: a real microphone in a browser, real browser MediaRecorder codecs, and live speech-to-text vendor behavior. The server has a provider interface and generic HTTPS endpoint adapter configured by `FLOTILLA_STT_URL`; no vendor integration is claimed.
