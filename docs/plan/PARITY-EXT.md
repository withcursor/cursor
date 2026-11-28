# Parallel extension parity ledger

Status values: `done`, `blocked`, `needs-human-login`, `n-a`, `pending`. This ledger covers only T2 BEYOND rows and T4 VM rows for the parallel run; CAPY rows remain owned by the unblock run in `PARITY.md`.

| id | name | status | unit | PR | test | note |
|---|---|---|---|---|---|---|
| BEYOND-001 | persistent per-user browser computer | done | captain-03 | #117 | make check | persistent computer lifecycle merged |
| BEYOND-002 | computer tools via Flotilla MCP proxy | done | captain-07 | #123 | make check | MCP computer proxy merged |
| BEYOND-003 | live view + takeover | done | captain-12 | #132 | make check | live takeover seam merged; real browser live-check pending for mehdi |
| BEYOND-004 | password never seen | done | captain-12 | #132 | make check | password field/takeover lockout design merged; real webmail live-check pending for mehdi |
| BEYOND-005 | web.search + web.fetch | done | captain-05 | #115 | make check | research search/fetch merged |
| BEYOND-006 | cited report + deterministic checker | done | captain-09 | #119 | make check | citation checker merged |
| BEYOND-007 | evidence-gated done + one report shape | blocked | captain-13 | #135 | make eval-captain | done-gate seam merged; runner/digest enforcement requires mehdi decision on unblock-held runner/scheduler integration |
| BEYOND-008 | agent memory tools, scopes, work log, retrieval, secret refusal | done | captain-06 | #116 | make check | scoped memory merged |
| BEYOND-009 | skill capture with approval | done | captain-11 | #124 | make check | approved skill capture merged |
| BEYOND-010 | kernel action gate + approval cards + rules | done | captain-04 | #112 | make check | kernel action gate merged |
| BEYOND-011 | nonce-fenced untrusted content everywhere | done | captain-08 | #118 | make check | untrusted fencing inventory merged |
| BEYOND-012 | agent_audit log + page | done | captain-10 | #120 | make check | audit page merged |
| BEYOND-013 | speed: warm computer, snapshot-first, caches, crew.start_many, routine model, timings | blocked | captain-14 | #137 | make eval-captain | speed primitives merged; production integration requires mehdi decision on unblock-held runner/research/computer files |
| BEYOND-014 | built-in captain-core playbook skill | done | captain-13 | #135 | make check | captain-core playbook mounted in Captain and crew prompts |
| BEYOND-015 | make eval-captain E1-E6 | done | captain-15 | #138 | make eval-captain | fixture eval harness merged; scenario-level integration caveats in CAPTAIN-EXIT |
| VM-001 | ComputeDriver seam + adapter to MachineDriver; default path byte-identical | done | vms-04 | #126 | make check | compute driver seam merged |
| VM-002 | host capacity + quota allocator + kernel compute guard | done | vms-02 | #113 | make check | quota guard merged |
| VM-003 | flotilla-hostd or flotilla-runner compute serve; unix socket + token; fixed verbs; fake backend | done | vms-03 | #125 | make check | hostd merged |
| VM-004 | docker-isolated backend | done | vms-05 | #129 | make check | docker isolated backend merged |
| VM-005 | lima backend | done | vms-06 | #130 | make check | Lima backend merged; real boot needs mehdi machine |
| VM-006 | guest image + provisioning | done | vms-07 | #134 | make check | guest image/provisioning merged; real boot needs mehdi machine |
| VM-007 | routing Captain runs and crew threads to own computer | blocked | vms-09 | #136 | make eval-vms | routing seam merged; runner execution integration requires mehdi decision on unblock-held runner files |
| VM-008 | egress through gate + assertIsolated for computers | done | vms-08 | #131 | make check | compute isolation assertions merged |
| VM-009 | Settings Compute UI + per-Captain toggle + lifecycle buttons + approval cards | done | vms-10 | #139 | make check | compute settings UI/API merged; live backend check pending |
| VM-010 | flotilla doctor + remote access docs | blocked | vms-11 | #141 | make check | doctor CLI/docs merged; web-shell reuse requires mehdi decision on hostd transport protocol seam |
| VM-011 | make eval-vms + exit scenarios | done | vms-12 | #143 | make eval-vms | fixture eval harness and VMS exit merged |
