# Parallel extension parity ledger

Status values: `done`, `blocked`, `needs-human-login`, `n-a`, `pending`. This ledger covers only T2 BEYOND rows and T4 VM rows for the parallel run; CAPY rows remain owned by the unblock run in `PARITY.md`.

| id | name | status | unit | PR | test | note |
|---|---|---|---|---|---|---|
| BEYOND-001 | persistent per-user browser computer | done | captain-03 | https://github.com/flotilla-ai/flotilla/pull/117 | vitest computer; make check | persistent Chromium/Xvfb lifecycle merged |
| BEYOND-002 | computer tools via Flotilla MCP proxy | pending |  |  |  |  |
| BEYOND-003 | live view + takeover | pending |  |  |  |  |
| BEYOND-004 | password never seen | pending |  |  |  |  |
| BEYOND-005 | web.search + web.fetch | done | captain-05 | https://github.com/flotilla-ai/flotilla/pull/115 | vitest research; make check | fixture/local search-fetch path; live keys unverified |
| BEYOND-006 | cited report + deterministic checker | done | captain-09 | https://github.com/flotilla-ai/flotilla/pull/119 | vitest research-report; make check | deterministic citations and live recheck hardening merged |
| BEYOND-007 | evidence-gated done + one report shape | pending |  |  |  |  |
| BEYOND-008 | agent memory tools, scopes, work log, retrieval, secret refusal | done | captain-06 | https://github.com/flotilla-ai/flotilla/pull/116 | vitest memory-v2; make check | scoped memory, worklog, secret refusal merged |
| BEYOND-009 | skill capture with approval | pending |  |  |  |  |
| BEYOND-010 | kernel action gate + approval cards + rules | done | captain-04 | https://github.com/flotilla-ai/flotilla/pull/112 | vitest action-gate; make check | kernel gate, approvals, audit writes merged |
| BEYOND-011 | nonce-fenced untrusted content everywhere | done | captain-08 | https://github.com/flotilla-ai/flotilla/pull/118 | vitest fencing; make check | source inventory and key integrations merged |
| BEYOND-012 | agent_audit log + page | pending |  |  |  |  |
| BEYOND-013 | speed: warm computer, snapshot-first, caches, crew.start_many, routine model, timings | pending |  |  |  |  |
| BEYOND-014 | built-in captain-core playbook skill | pending |  |  |  |  |
| BEYOND-015 | make eval-captain E1-E6 | pending |  |  |  |  |
| VM-001 | ComputeDriver seam + adapter to MachineDriver; default path byte-identical | pending |  |  |  |  |
| VM-002 | host capacity + quota allocator + kernel compute guard | done | vms-02 | https://github.com/flotilla-ai/flotilla/pull/113 | vitest compute quota; make check | capacity/quota guard merged |
| VM-003 | flotilla-hostd or flotilla-runner compute serve; unix socket + token; fixed verbs; fake backend | pending |  |  |  |  |
| VM-004 | docker-isolated backend | pending |  |  |  |  |
| VM-005 | lima backend | pending |  |  |  |  |
| VM-006 | guest image + provisioning | pending |  |  |  |  |
| VM-007 | routing Captain runs and crew threads to own computer | pending |  |  |  |  |
| VM-008 | egress through gate + assertIsolated for computers | pending |  |  |  |  |
| VM-009 | Settings Compute UI + per-Captain toggle + lifecycle buttons + approval cards | pending |  |  |  |  |
| VM-010 | flotilla doctor + remote access docs | pending |  |  |  |  |
| VM-011 | make eval-vms + exit scenarios | pending |  |  |  |  |
