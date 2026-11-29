# unblock-33 runner device plane

ROWS: CAPY-228, CAPY-250, CAPY-255, CAPY-257, CAPY-260.

Measured:

```text
cd apps/runner && pnpm test
# pass 1
# fail 0

pnpm --filter @flotilla/server exec vitest run src/device-plane/device-plane.test.ts
Test Files  1 passed (1)
Tests  1 passed (1)
```

The runner test uses a local HTTP server implementing the real API shapes. It proves email sign-in, SSO-provider fixture behavior for Google/GitHub, first-run pairing link/code/terminal QR output, approval polling, a second independent runner pairing by code, headless execution of the real `packages/adapters/fake/bin/fake-agent` fixture, foreground/fatal-exit semantics, tmux/systemd/launchd templates, and revoke -> 401 -> token clear -> re-pair-required behavior.

The server `device-plane` seam maps missing/revoked device bearer tokens to the runner's 401 re-pair contract.

`qrcode` is MIT and is recorded in `THIRD_PARTY_NOTICES.md`.

Unverified: real browser Google/GitHub SSO redirects, QR scanning by a phone camera, desktop OS service installation, long-running daemon supervision, and real server Postgres pairing end-to-end. The test uses the documented local mock and does not claim live vendor behavior.
