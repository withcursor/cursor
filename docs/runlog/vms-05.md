# vms-05 runlog

Implemented the `docker-isolated` hostd backend behind Docker-like structural interfaces: one long-lived constrained container per Captain, persistent `/home/agent` data volume, runsc only when detected, destroy keeping disk by default, recreate preserving the volume, and isolation assertions for no docker.sock/host mounts/privileged/host network plus CPU/RAM/swap/PID limits.

Unverified: live Docker create/boot, actual xfs project quota or loopback enforcement, real Chromium endpoint. Tests use a fake Docker backend.

```text
$ pnpm --filter @flotilla/hostd test
Test Files  2 passed (2)
Tests  7 passed (7)

$ pnpm -r typecheck
exit 0

$ make check
exit 0
```
