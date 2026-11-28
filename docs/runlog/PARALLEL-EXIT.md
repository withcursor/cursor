# Parallel exit report

Date: 2026-11-28. Branch under test: `flotilla/p1` at `4257026` before the final ledger/exit PRs. Scope: T2 Captain quality, T3 optional Devin CLI adapter, and T4 optional own-computer VMs only. The unblock/CAPY run remained separate.

## Row status

| Track | Rows | Done | Blocked | Needs human login | n-a |
|---|---|---:|---:|---:|---:|
| T2 Captain | BEYOND-001..015 | 13 | 2 | 0 | 0 |
| T4 VMs | VM-001..011 | 9 | 2 | 0 | 0 |
| Total | 26 rows | 22 | 4 | 0 | 0 |

No `PARITY-EXT.md` row remains pending after the final psync PR.

## Per-track result

**T2 Captain quality.** Done rows cover persistent browser computers, MCP tools, approval-gated actions, nonce fencing, research citation checking, approval cards, notifications, digest/catch-up, audit UI, memory/skill capture, captain-core playbook, and the eval harness. `BEYOND-003` and `BEYOND-004` are implementation-done but still need the real browser/webmail live check. `BEYOND-007` and `BEYOND-013` are blocked because production runner/digest/research/computer integration points are shared files held by the unblock run; completing them needs mehdi to decide whether to authorize focused integration there or accept the fixture seams.

**T3 Devin CLI adapter.** Blocked. PR #127 was closed unmerged. Within the strict adapter-only scope, the implementation could not safely enforce owner identity, persist credentials/snapshots correctly, or satisfy catalog contracts without touching shared interfaces and files explicitly out of scope. No Devin credential was stored, copied, logged, proxied, or used. The terms-of-service decision remains mehdi's; this run does not decide or represent that the adapter is permitted.

**T4 own-computer VMs.** Done rows cover quota seams, default-off isolation, host helper, compute driver seam, Docker and Lima backends, guest provisioning, network isolation, settings UI/API, and eval harness. `VM-007` is blocked because the routing seam is merged but actual runner execution integration touches unblock-held files. `VM-010` is partially implemented and blocked for the web-shell piece: `flotilla doctor`, remote-access documentation, and the CLI seam merged, but reusing an own-computer transport in the web shell needs mehdi's decision on a hostd `ProcessTransport` protocol seam.

## Eval scorecards

Captain eval on final branch head, measured:

```text
make eval-captain
exit 0
{"passed":6,"total":6,"p50Ms":580,"p95Ms":673}
```

VMS eval on final branch head, measured:

```text
make eval-vms
exit 0
{"passed":5,"unverified":2,"failed":0,"total":7,"p50Ms":585,"p95Ms":1204}
```

The two VMS unverified rows are E3/E4 real persistence scenarios: unit suites pass, but the fixtures do not prove a real browser cookie surviving Docker sleep/wake or real Lima recreate/data-disk persistence. The scorecard now reports that instead of a false pass.

## Final checks

Measured on the final checkout unless noted:

```text
make check
exit 0

python3 docs/plan/scripts/ledger_check.py
exit 0
PARITY-EXT: 26 rows covered exactly once

python3 docs/plan/scripts/parity_coverage.py P2 P3 P4
exit 0
P2: 353 rows covered exactly once
```

Compose measured on the same tree as the vms-12 merge:

```text
docker compose up -d --build --wait
exit 0
curl -fsS localhost:8080/healthz
ok
```

The first immediate curl after `--wait` was reset by the peer; retrying after startup returned `ok`. This is measured, not proof of production readiness.

## Live checks for mehdi

These were intentionally not performed because they require real accounts, machines, network enrollment, or external services:

1. Real webmail live takeover/password-invisibility check. Command/path: create or use a Captain computer, open live view, take over, log in to a real webmail account, and confirm typed passwords are not logged or exposed.
2. Real search API key behavior. Configure the selected search provider key locally, run a research task, and inspect citations/cost behavior. No paid key was used in this run.
3. Arch Linux laptop Lima/KVM check: install/configure Lima, run `flotilla doctor`, enable own computers, start a Captain computer, and test sleep/wake persistence.
4. Mac Lima/vz check: same as Arch but with the vz backend.
5. Tailscale check: run `flotilla doctor`, enroll the machine, use `tailscale serve`, verify localhost/direct binding behavior documented in `docs/remote-access.md`, and test remote shell access.
6. Real-send approval behavior: connect a real browser/service account and verify no message is sent before an approval card is answered.
7. Real browser/computer restart persistence: restart the host and browser computer, then verify profile state and CDP recovery.

## Not proven

- Full production evidence-gated completion behavior; only the done-gate seam and fixture tests are proven.
- Production speed behavior; only speed primitives and fixture tests are proven.
- Real Docker/Lima data persistence, cold-start timing, and warm-wake timing.
- Real remote access through Tailscale, Headscale, or SSH.
- Real vendor login/password privacy and human takeover behavior in a production browser session.
- Runner routing of actual Captain and crew executions into isolated computers.
- Web-shell reuse of own-computer process transport.
- Devin CLI adapter legality, terms compliance, or runtime behavior.

## Files skipped because unblock work held them

Shared runner/scheduler/digest/computer execution files were not edited when active unblock PRs owned them. That constraint is the direct cause of blocked production integration for `BEYOND-007`, `BEYOND-013`, and `VM-007`. The web-shell/transport protocol seam for `VM-010` likewise crosses shared host/server boundaries and was left for a mehdi-approved follow-up rather than hidden inside a scoped unit.

## Safety audit

- Secrets: no real secrets, tokens, keys, or credentials were printed, logged, committed, copied, proxied, or used. Automated scan of patches for this run's 33 PRs found 2 raw secret-pattern hits; both were reviewed as intentional test fixture literals (`password: hunter2` and a dummy token shape), not credentials.
- Licenses/dependencies: no paid API dependency was added. Scan of this run's PR patches found 12 raw license-name hits; reviewed hits were policy/research documentation saying to avoid AGPL/GPL/SSPL or test/doc references, not added copyleft dependencies. Dependency review at implementation time found no new copyleft runtime dependency requiring a license exception.
- Git safety: this run's PRs targeted `flotilla/p1`, not `main`; scan of merge metadata found no non-`flotilla/p1` base. No branch was force-pushed or deleted. `main` was not merged into or pushed to by this run.
- Approval safety: destructive compute lifecycle actions require approval cards; isolation defaults remain off.
- Input/privacy safety: live takeover input is designed not to be logged or persisted; real verification remains pending.

## Ready beside the unblock run?

Yes, with caveats. The T2/T4 work is merged on `flotilla/p1` as independent seams, fixtures, docs, UI, and eval harnesses, and the final tree passes `make check`, both eval harnesses, ledger validation, compose startup, and `/healthz`. It is not production-complete because four rows remain blocked on mehdi-owned integration decisions and the real machine/account/network checks above remain unperformed. T3 is not ready and is correctly absent rather than merged in an unsafe partial form.
