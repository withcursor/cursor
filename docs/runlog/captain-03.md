# captain-03 computer lifecycle

## Claims

measured:
- `deploy/computer.Dockerfile` builds `flotilla-computer:dev` locally. It contains Debian slim, Chromium headful on Xvfb, no window manager, and pinned `@playwright/mcp@0.0.67`; Chromium is an unmodified external binary.
- `ComputerService` creates one `flt-computer-<user>` container name, one persistent `flt-computer-profile-<user>` volume and one isolated network name per user.
- Containers have no published ports; CDP remains bound to `127.0.0.1` inside the container.
- First use creates and starts the computer; later sleeps wake without recreation. Missing containers reconcile to `stale`.
- Captain threads and crew threads explicitly carrying `engine.computer === true` can allocate screens; other principals are denied. Open screens are capped (default 4) and close by run.
- `ComputerService.sleepIdle` sleeps running computers with no open screens after `FLOTILLA_COMPUTER_IDLE_MIN` (default 15 minutes).

## Test output

```text
$ pnpm --filter @flotilla/server exec vitest run src/computer/computer.test.ts
Tests  3 passed (3)

$ make computer-image
#6 naming to docker.io/library/flotilla-computer:dev
#6 DONE 26.3s
exit 0

$ pnpm -r typecheck
exit 0
```

## Unverified

- Browser interaction inside the image is unverified (captain-07 owns the computer proxy); local image build itself passed.
- Enforcement of private/link-local egress policy depends on attaching the created network to the gate in deployment; unit tests use a mocked driver.
