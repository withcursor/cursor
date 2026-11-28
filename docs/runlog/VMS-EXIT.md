# Own-computer VMs exit report

## Row status

| Row | Status | Evidence / cause |
|---|---|---|
| VM-001 ComputeDriver seam | done | vms-04 / PR #126 |
| VM-002 capacity/quota guard | done | vms-02 / PR #113 |
| VM-003 hostd fixed verbs | done | vms-03 / PR #125 |
| VM-004 docker-isolated backend | done | vms-05 / PR #129 |
| VM-005 Lima backend | done | vms-06 / PR #130; real Lima boot unverified |
| VM-006 guest image/provisioning | done | vms-07 / PR #134; real guest boot unverified |
| VM-007 Captain/crew routing | blocked | routing seam merged in vms-09 / PR #136; runner integration remains held by unblock-owned runner files |
| VM-008 egress/isolation assertions | done | vms-08 / PR #131 |
| VM-009 Settings Compute UI | done (fixture/API) | vms-10 / PR #139; real backend lifecycle unverified |
| VM-010 doctor/remote docs/shell | blocked | CLI/docs in vms-11 / PR #141; web-shell reuse lacks a ProcessTransport protocol seam |
| VM-011 eval/exit | done (fixture harness) | vms-12; measured local harness below |

## Measured checks in this VM

```text
node scripts/eval-vms.mjs
exit 0
{"passed":5,"unverified":2,"failed":0,"total":7,"p50Ms":575,"p95Ms":1257}
```

The harness uses fake backends/local fixture tests. `coldStartMs` and `warmWakeMs` are null because no real backend booted. Backend coverage is labeled `fixture/unit` in the JSON scorecard.

## Eval scenario honesty

- E1 default-off zero-impact: focused compute-isolation fixture suite passed.
- E2 quota denial/card: focused compute-quota fixture suite passed.
- E3 docker create/sleep/wake cookie persistence: only the docker-isolated fake/unit seam passed; real browser cookie persistence is unverified.
- E4 recreate data disk: only Lima/docker unit seams passed; real VM disk persistence is unverified.
- E5 budget exhaustion stop: allocation-state seam passed; end-to-end runner stop is blocked with VM-007 integration.
- E6 egress refusal: isolation assertion seam passed; live network interception is unverified.
- E7 crew routing: routing-decision seam passed; actual runner execution is blocked with VM-007 integration.

## Live checks for mehdi

1. Arch Linux laptop with `/dev/kvm`: install Lima, build the guest image, start a Captain computer, run `flotilla doctor`, then create → sleep → wake and verify the fixture browser cookie survives.
2. Mac with Lima/vz: repeat create/recreate and verify the data disk and browser profile survive.
3. Tailscale: install/login personally, bind UI to localhost, configure tailnet serve, verify direct LAN access fails and tailnet access succeeds.
4. Remote shell: run `flotilla computer shell <captain>` on a real docker-isolated/Lima computer and verify the workspace/user.

## Unproven / not run

- `docker compose up -d --build --wait` and `curl -fsS localhost:8080/healthz`: unverified (not run on this branch yet; exact commands listed).
- No Tailscale install/login, no real VM boot, no vendor login, no paid API.
- Web shell does not yet reuse Own-computer transport because hostd transport is endpoint metadata rather than a process transport.

## Safety audit

Measured for this track's PRs: no direct pushes to `main`; PRs targeted `flotilla/p1`; no force-push was used; `.env.example` was not given secret values; hostd token handling does not log token contents in the reviewed implementation. Docker isolation tests assert no Docker socket mount, no privileged mode, read-only rootfs, dropped capabilities, PID/memory/CPU limits and isolated network. Lima snapshot restore is guarded by fixed verbs and no shell-string execution.
