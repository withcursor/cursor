# native-07 runlog: connect and session persistence

## Implemented (measured)
- Connect/sign-in screen with server URL, email, password, visible failure state, mouse submit, Enter submit, Tab traversal, paste, and initial keyboard focus.
- Real POST `/api/v1/auth/login` through `flotilla-client`; cookies/CSRF are held in memory and never printed.
- Credential persistence through `keyring` first and a `0600` JSON file fallback for headless Linux.
- Startup restores the stored connection, loads typed threads/captains/approvals/digest snapshots, routes expired credentials to the session-expired screen, and uses connect/offline fallback for unreachable servers.
- Fake server now covers `/api/v1/captains` and `/api/v1/captains/cap_1/digest` plus typed client snapshot tests.
- Real screenshot: `docs/native/qa/native-07.png` captured under Xvfb with GL forced (`VK_ICD_FILENAMES=/nonexistent`, `VK_DRIVER_FILES=/nonexistent`).

## Output
```text
$ cargo test -p flotilla-desktop -p flotilla-screens -p flotilla-client -p flotilla-fake
test result: ok. 6 passed; 0 failed
test result: ok. 0 passed; 0 failed
test result: ok. 1 passed; 0 failed
test result: ok. 12 passed; 0 failed
exit=0

$ cargo build -p flotilla-desktop
exit=0

$ identify -format '%wx%h mean=%[mean]' docs/native/qa/native-07.png
1280x800 mean=3808.7

$ make -C apps/desktop check
advisories ok, bans ok, licenses ok, sources ok
scripts/ui-lint.sh
scripts/check-bans.sh
scripts/test-ui-lint.sh
exit=0
```

Root `make check`: exit 0 (lint completed with pre-existing warnings only).

## Unverified / not included
- No live real Flotilla server login was attempted (`unverified real-server`; tests are fake-only by rule).
- macOS/Windows keychain behavior is unverified because this VM is Linux.
- Secret Service is not available in the headless VM, so keychain fallback behavior is tested through forced unavailable entries rather than a real desktop keyring (`unverified real-keychain`).
