# vms-04 compute seam

## Claims

measured:
- Core defines the ComputeDriver seam once with capacity/create/start/stop/snapshot/restore/recreate/destroy/transport/cdpEndpoint and typed backend/verb errors.
- `FLOTILLA_COMPUTE_ISOLATION` unset or `0` resolves the legacy adapter without contacting hostd or an isolated backend.
- Missing enabled backends fail closed with `backend-missing`; unsupported legacy verbs fail closed with `verb-unimplemented`.
- Type-level routing maps isolated Captain/crew threads to separate `/home/agent/workspaces/<captain>/<thread>` paths and Linux user `agent`; default remains `/workspace`.
- The dockerode snapshot test covers the default thread container security/resource/network fields unchanged from pre-run behavior.

## Test output

```text
$ pnpm --filter @flotilla/core exec vitest run src/compute/compute.test.ts
Tests  2 passed (2)

$ pnpm --filter @flotilla/server exec vitest run src/compute-driver/compute-driver.test.ts
Tests  4 passed (4)

$ pnpm -r typecheck
exit 0

$ make check
exit 0
```
