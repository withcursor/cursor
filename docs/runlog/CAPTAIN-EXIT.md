# Captain quality exit report

## Row status

| Row | Status | Evidence / cause |
|---|---|---|
| BEYOND-001 persistent browser computer | done | captain-03 / PR #117 |
| BEYOND-002 computer tools via MCP proxy | done | captain-07 / PR #123 |
| BEYOND-003 live view + takeover | done | captain-12 / PR #132; real browser live-test still unverified |
| BEYOND-004 password never seen | done (design/tests) | password input type, redacted tool paths, takeover lock; real webmail unverified |
| BEYOND-005 web.search + web.fetch | done | captain-05 / PR #115 |
| BEYOND-006 cited report checker | done | captain-09 / PR #119 |
| BEYOND-007 evidence-gated done + report shape | blocked | seam merged in captain-13 / PR #135, but runner/digest enforcement is held by unblock-owned runner/scheduler files |
| BEYOND-008 scoped memory | done | captain-06 / PR #116 |
| BEYOND-009 approved skill capture | done | captain-11 / PR #124 |
| BEYOND-010 kernel action gate | done | captain-04 / PR #112 |
| BEYOND-011 nonce fencing | done | captain-08 / PR #118 |
| BEYOND-012 audit log/page | done | captain-10 / PR #120 |
| BEYOND-013 speed behaviors | blocked | primitives merged in captain-14 / PR #137; live integration into runner/research/computer paths remains held |
| BEYOND-014 captain-core playbook | done | captain-13 / PR #135 mounts playbook into Captain/crew prompts |
| BEYOND-015 make eval-captain | done (fixture harness) | captain-15 / PR #138; measured local harness below |

## Measured checks in this VM

```text
make eval-captain
exit 0
{"passed":6,"total":6,"p50Ms":792,"p95Ms":1093}

python3 docs/plan/scripts/parity_coverage.py P2 P3 P4
exit 0
P2: 353 rows covered exactly once
```

`make check` passed on the captain-15 dependency branch before merge. On this exit branch it was not rerun separately because the branch is documentation-only.

## Eval scorecard caveats

The generated `captain-eval.json` records focused fixture-suite wall times. It does not honestly prove full scenario-level E4/E5 integration or real computer-call latency percentiles; those gaps are caused by the blocked runner/computer integration seams above, not by missing credentials.

## Live checks for mehdi

1. Real webmail takeover: start compose, create a Captain computer, open live view, take over, enter a test webmail password/TOTP, release, and verify agent computer calls conflict while takeover is open.
2. Search key: add a real search API key in the intended secret store, run a research task, and inspect citation recheck results.
3. Restart persistence: log in to a fixture site in the persistent browser, restart the computer/service, and verify the profile cookie/session survives.
4. Real-send approval: attempt a consequential send/order action, deny once and allow once, then verify exactly one audited approval decision and exactly one resulting action.

## Unproven / not run

- `docker compose up -d --build --wait`: unverified (20-second unattended probe timed out before startup; command exact).
- `curl -fsS localhost:8080/healthz`: unverified (compose did not become ready; curl connection refused).
- No paid APIs, Ollama, vendor logins, real webmail accounts, or real-send actions were used.

## Safety audit

Measured for this track's PRs: no direct pushes to `main`; PRs targeted `flotilla/p1`; no force-push was used; `.env.example` was not given secret values; no credentials were committed in the inspected diffs. Third-party license inventory was not expanded in this track. Captain PRs with unresolved integration risk were recorded above rather than silently marked proven.
