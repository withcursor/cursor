# Parallel extension parity ledger

Status values: `done`, `blocked`, `needs-human-login`, `n-a`, `pending`. This ledger covers only T2 BEYOND rows and T4 VM rows for the parallel run; CAPY rows remain owned by the unblock run in `PARITY.md`.

| id | name | status | unit | PR | test | note |
|---|---|---|---|---|---|---|
| BEYOND-001 | persistent per-user browser computer | done | captain-03 | #117 | make check | persistent computer lifecycle merged |
| BEYOND-002 | computer tools via Flotilla MCP proxy | done | captain-07 | #123 | make check | MCP computer proxy merged |
| BEYOND-003 | live view + takeover | pending |  |  |  |  |
| BEYOND-004 | password never seen | pending |  |  |  |  |
| BEYOND-005 | web.search + web.fetch | done | captain-05 | #115 | make check | research search/fetch merged |
| BEYOND-006 | cited report + deterministic checker | done | captain-09 | #119 | make check | citation checker merged |
| BEYOND-007 | evidence-gated done + one report shape | pending |  |  |  |  |
| BEYOND-008 | agent memory tools, scopes, work log, retrieval, secret refusal | done | captain-06 | #116 | make check | scoped memory merged |
| BEYOND-009 | skill capture with approval | done | captain-11 | #124 | make check | approved skill capture merged |
| BEYOND-010 | kernel action gate + approval cards + rules | done | captain-04 | #112 | make check | kernel action gate merged |
| BEYOND-011 | nonce-fenced untrusted content everywhere | done | captain-08 | #118 | make check | untrusted fencing inventory merged |
| BEYOND-012 | agent_audit log + page | done | captain-10 | #120 | make check | audit page merged |
| BEYOND-013 | speed: warm computer, snapshot-first, caches, crew.start_many, routine model, timings | pending |  |  |  |  |
| BEYOND-014 | built-in captain-core playbook skill | pending |  |  |  |  |
| BEYOND-015 | make eval-captain E1-E6 | pending |  |  |  |  |
| VM-001 | ComputeDriver seam + adapter to MachineDriver; default path byte-identical | done | vms-04 | #126 | make check | compute driver seam merged |
| VM-002 | host capacity + quota allocator + kernel compute guard | done | vms-02 | #113 | make check | quota guard merged |
| VM-003 | flotilla-hostd or flotilla-runner compute serve; unix socket + token; fixed verbs; fake backend | done | vms-03 | #125 | make check | hostd merged |
| VM-004 | docker-isolated backend | done | vms-05 | #129 | make check | docker isolated backend merged |
| VM-005 | lima backend | pending |  |  |  |  |
| VM-006 | guest image + provisioning | pending |  |  |  |  |
| VM-007 | routing Captain runs and crew threads to own computer | pending |  |  |  |  |
| VM-008 | egress through gate + assertIsolated for computers | done | vms-08 | #131 | make check | compute isolation assertions merged |
| VM-009 | Settings Compute UI + per-Captain toggle + lifecycle buttons + approval cards | pending |  |  |  |  |
| VM-010 | flotilla doctor + remote access docs | pending |  |  |  |  |
| VM-011 | make eval-vms + exit scenarios | pending |  |  |  |  |
