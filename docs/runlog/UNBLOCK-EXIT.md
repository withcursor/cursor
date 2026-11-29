# Unblock exit report

Date: 2026-11-29. Branch under audit: `flotilla/p1` at `e78fa7f` plus this documentation-only exit branch.

## Required check output

`pnpm -r typecheck` on this branch: `typecheck=0`. `make check` on this branch: `check=0`. Relevant output: server `Test Files 122 passed (122)`, `Tests 447 passed | 1 skipped (448)`; web `Test Files 46 passed (46)`, `Tests 89 passed (89)`; adapter packages passed; lint completed with warnings only.

Compose health: `docker compose -p flotilla-u52 up -d --wait` reached healthy containers; `curl localhost:8080/healthz` printed `ok` (`compose_rc=0`). The throwaway compose project was then stopped with `down -v`.

## Parity coverage

Baseline at `f08de2a`: 639 rows: 394 done, 199 blocked, 24 needs-human-login, 22 n-a, 0 pending.

Final ledger after unblock-01 through unblock-51: 639 rows: 592 done, 1 blocked, 24 needs-human-login, 22 n-a, 0 pending.

| Phase | done | blocked | needs-human-login | n-a | pending |
|---|---:|---:|---:|---:|---:|
| P1 | 42 | 0 | 8 | 0 | 0 |
| P2 | 337 | 0 | 16 | 0 | 0 |
| P3 | 191 | 1 | 0 | 0 | 0 |
| P4 | 22 | 0 | 0 | 0 | 0 |
| n/a | 0 | 0 | 0 | 22 | 0 |

All 52 unblock units were attempted serially. Units 01-51 are merged in `flotilla/p1`; this is unit 52. No unblock unit was abandoned as a whole-unit blocker.

## Remaining blocked row

| Row | What mehdi must do |
|---|---|
| CAPY-208 | Decide the machine-isolation design: either relax pool isolation for an explicit machine option or redesign machine runtime/sidecar orchestration. Measured rootless Docker inside the current nested Docker runtime fails because user-namespace UID mapping is not permitted. This is a security/product decision, not a missing implementation detail. |

## Live checks for mehdi, grouped by what unlocks them

### Vendor accounts and OAuth unlock connector checks

- Slack app credentials/socket mode: install the app, complete OAuth, then exercise mention commands, thread reads, PR cards/buttons, message/reaction automation triggers, quiet posts, and issue unfurls.
- Linear OAuth/webhook registration: connect a workspace, delegate an issue, verify thread links/progress/comments, stop interrupts, Captain mention routing, status clicks, and automation lifecycle triggers.
- GitHub app/token/webhooks: verify live PR creation/update, reactions, webhook event mapping, autofix, deployments, fork remote behavior, GPG/dependency review surfaces.
- Azure/AWS/Google Cloud/Vault credentials: verify cloud federation token exchange, revocation/TTL behavior, and organization connection priorities.
- Claude/Codex/vendor model accounts: run one thread per official CLI login, then verify connection run-out and free-model approval behavior.

### Cloud phone provider access unlocks mobile checks

Configure the real provider/API capacity (Revyl or chosen replacement), then verify mobile build start/retry/cancel, iOS and Android runner specs, phone allocation/waiting, control actions, frames, logs, sleep/end lifecycle, pricing metering, and real screen transport.

### Physical/virtual devices unlock runner and transfer checks

Pair real Linux/macOS/Windows devices, scan the QR pairing flow, run the device daemon as a service, execute device jobs, test sleep/wake/power behavior, cloud checkpoints, cloud↔device and device↔device transfers, process/file decisions, and desktop companion copy behavior.

### Desktop OS packaging/signing unlocks desktop checks

Build and sign real Electron artifacts, install on macOS/Windows/Linux, verify tray/dock persistence, multiple windows/tabs/split panes, open-file behavior, badges, crash archive contents, and auto-update installation. Linux headless startup uses `xvfb-run` as documented.

### Browser/user interaction unlocks UI checks

Use a real browser for setup/login/thread creation, composer queues/cards, settings/models, issue boards, PR pages, viewer fidelity for large Office/PDF/CAD/media files, push notification permission/delivery, microphone dictation, SSO redirects, visual checks, and mobile browser control surfaces.

### Pool-machine security decision unlocks nested container checks

After the CAPY-208 decision, test Docker/Compose inside a pool machine using the approved isolation/sidecar design. Do not weaken the hardened driver silently.

### Production operations unlock infrastructure checks

Run real egress/preview traffic, machine hibernation/snapshot restore, scheduler restart recovery, production Slack/Linear webhook subscriptions, automation scheduling/offboarding workflows, live deployment previews, and production chat/card rendering.

## Safety audit

- `main` was never pushed or merged.
- `flotilla/p1` moved through squash-merged PRs during the unblock run; no direct integration pushes were used.
- No secrets or vendor credentials were committed. `.env.example` contains names only.
- Tests used fake adapters, local Postgres, recorded fixtures, local mocks, or free/local behavior only. No paid API calls, real vendor logins, or Ollama were used.
- Dependency policy was respected for core dependencies: MIT / Apache-2.0 / BSD / ISC. `THIRD_PARTY_NOTICES.md` documents external unmodified GPL-family binaries/tools where they are optional and not linked into Flotilla core.
- Slack/Linear connector tokens are server-side secret references and are not exposed through agent runtime environment preparation.

## Readiness

`flotilla/p1` is not complete Capy parity because CAPY-208 remains blocked and live vendor/device behavior is unverified. It is ready for human review as the completed unblock-run implementation: 592 rows done, every other row explicitly classified, and exactly one row-level blocked cause requiring a human security/design decision.
