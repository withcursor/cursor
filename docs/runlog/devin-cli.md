# devin-cli runlog

Added `@flotilla/adapter-devin-cli`, fake-CLI tests, env-gated registration, optional image, and operator documentation. Devin platform terms §2(iii) ban using the service to build competing products; Flotilla may overlap, so enabling this adapter is mehdi's call. It only runs the owner's own threads. SWE-2 is free in Desktop/CLI through Nov 30, 2026 (Pacific) and SWE-2.1 through Dec 8, 2026 (Pacific); paid quota applies afterward.

Unverified: real login, real model output format, real egress hosts, real exit codes, behavior after the free windows end.

Live check for mehdi after choosing to accept the terms risk:

```sh
docker build -f deploy/thread-devin.Dockerfile -t flotilla-thread-devin:dev .
FLOTILLA_ADAPTER_DEVIN_CLI=1 pnpm --filter @flotilla/server dev
# inside a trusted thread shell:
devin auth login --force-manual-token-flow
```


## Measured verification

```text
$ pnpm --filter @flotilla/adapter-devin-cli test
Test Files  1 passed (1)
Tests  7 passed (7)

$ pnpm --filter @flotilla/server exec vitest run src/devin-cli-registration.test.ts
Test Files  1 passed (1)
Tests  1 passed (1)

$ pnpm -r typecheck
exit 0

$ make check
exit 0
```
