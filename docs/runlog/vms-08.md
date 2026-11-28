# vms-08 runlog

Implemented compute isolation assertions covering non-root execution, no docker.sock or host mounts, no privileged/host networking, CPU/RAM/swap/PID limits, and a single internal gate network. Added docker gate-network planning plus Lima restrict=on/gate-forwarding config validation and explicit weaker vz enforcement labeling.

Unverified: a live direct-public-IP egress probe. Local command for a provisioned host: start an isolated computer, then run a shell inside it and try `python3 -c "import urllib.request;urllib.request.urlopen('http://1.1.1.1',timeout=3)"`; it must fail while an approved gated host succeeds.

```text
$ pnpm --filter @flotilla/server exec vitest run src/compute-isolation/compute-isolation.test.ts
Test Files  1 passed (1)
Tests  3 passed (3)

$ pnpm -r typecheck
exit 0

$ make check
exit 0
```
