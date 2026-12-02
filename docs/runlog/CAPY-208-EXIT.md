# CAPY-208 exit report

Date: 2026-11-29. Branch: `flotilla/208-04-proof-ledger-exit`. Row: CAPY-208.

## Result

CAPY-208 is `done`. The approved redesign was implemented and live-proven: an unprivileged sysbox-runc dockerd sidecar per thread, attached only to the thread's internal network, with the hardened thread container unchanged. No relaxed pool isolation was introduced.

The complete live evidence is in `docs/runlog/208-04.md`. Summary:

- `docker run --rm hello-world` inside the real thread: passed.
- `docker compose up` of a two-service fixture inside the real thread: passed (`compose=0`).
- Real thread inspection: `assertIsolated=pass`; real sidecar inspection: `assertSidecarIsolated=pass`.
- Nested direct numeric egress to `1.1.1.1`: failed with `Network unreachable`.
- Nested egress through the gate proxy: passed (`proxy_rc=0`) and gate logged `example.com verdict=allow`.
- Option off: thread started normally and Docker failed cleanly with `Cannot connect to the Docker daemon`.
- sysbox absent: thread started without sidecar and returned typed reason `no-sysbox` / `sysbox-runc is not registered with Docker`.
- Driver lifecycle cleanup left no matching containers, volumes, or networks.

## Required gates

Measured on this branch before opening the PR:

```text
pnpm -r typecheck: typecheck=0
make check: makecheck=0
```

Relevant test output:

```text
apps/server test:  Test Files  122 passed (122)
apps/server test:       Tests  452 passed | 1 skipped (453)
apps/web test:  Test Files  46 passed (46)
apps/web test:       Tests  89 passed (89)
apps/gate test:       Tests  6 passed (6)
```

Lint completed with existing warnings only; no lint failure.

Compose health proof:

```text
docker compose -p flotilla-208exit up -d --wait: compose_up=0
curl localhost:8080/healthz: first immediate attempt reset, retry 2 returned ok
health_ok=1
```

The transient first reset is recorded exactly as measured; the service then returned the required `ok` response.

## Ledger and coverage

`docs/plan/PARITY.md` now marks CAPY-208 `done` with unit `208-04`.

Final row counts in `PARITY.md`:

| status | rows |
|---|---:|
| done | 593 |
| blocked | 0 |
| needs-human-login | 24 |
| n-a | 22 |
| pending | 0 |
| total | 639 |

Phase counts:

| phase | done | blocked | needs-human-login | n-a | pending |
|---|---:|---:|---:|---:|---:|
| P1 | 42 | 0 | 8 | 0 | 0 |
| P2 | 337 | 0 | 16 | 0 | 0 |
| P3 | 192 | 0 | 0 | 0 | 0 |
| P4 | 22 | 0 | 0 | 0 | 0 |
| n/a | 0 | 0 | 0 | 22 | 0 |

There is no separate ledger/coverage checker script in the repository (`scripts/` contains only eval/e2e helpers), so the counts above were recounted directly from `PARITY.md` and recorded in `docs/plan/PROGRESS.md`.

## Safety scan

- No dependency or lockfile changes; no new core dependency/license surface was added in this unit.
- Sysbox remains an external host-installed runtime recorded in `THIRD_PARTY_NOTICES.md`; no installer ships in Flotilla.
- Secret-pattern scan over the working diff and new files found no keys/tokens. The live proof used only the disposable fake local gate token string `proof-token`, which was not committed as a credential.
- `main` was not pushed, merged, or used as a PR base. This branch targets `flotilla/p1` only.
- No force-push, branch deletion, deployment, repository creation, issue creation, or comments on others' PRs.

## Proof repair included in this unit

The first real pull through the gate exposed a gate process crash (`ERR_STREAM_WRITE_AFTER_END`) when proxy sockets reset. Because the proof cannot pass reliably if the egress gate crashes, this unit includes the minimal socket-error repair and regression test in `apps/gate`. It does not change proxy policy or allow any additional network access.

## Remaining caveats

Nested Docker inside pool machines requires the host to install sysbox externally and satisfy hostd's probe (`sysbox-runc`, cgroup v2, kernel >=5.4). Without it, nested containers are cleanly unavailable and the typed reason is surfaced.

Nested containers currently do not resolve the parent-network alias `gate` through nested dockerd DNS. The proof used the numeric sidecar-visible gate IP. This does not bypass isolation; it is a DNS ergonomics limitation recorded in `docs/plan/DECISIONS-LOG.md`.

The Compose proof used two short-lived `hello-world` services. It proves real nested Compose orchestration but not long-lived service-to-service application traffic.

All other rows requiring live vendor/device/production validation remain `needs-human-login` as classified in `PARITY.md`; they are outside CAPY-208.
