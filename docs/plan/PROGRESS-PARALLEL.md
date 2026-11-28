# Parallel run progress

## Next 3 actions

1. Merge Captain computer-proxy/audit/skill-capture units now in review.
2. Implement Captain live takeover/done-gate/speed and VM hostd/compute seam units in dependency order.
3. Keep T3 gated until no active unblock work touches `threads.route.ts` or `models-catalog/store.ts`.

Head SHA at orientation: `61c7aaa` (`unblock-07: issues web board (#102)`). Current head after citation merge batch: `43deaff`.

## T2 Captain quality

Status: planned; handoffs merged in PR #105. BEYOND-001/005/006/008/010/011 are `done`; BEYOND-002/009/012 are in progress/review; the rest remain pending.

## T3 Devin CLI adapter

Status: planned, not started. It starts only when no active unblock PR/branch touches `apps/server/src/routes/threads.route.ts` or `apps/server/src/models-catalog/store.ts`; it remains off by default.

## T4 own-computer VMs

Status: planned; handoffs merged in PR #107. VM-002 is `done`; VM-001/003..011 remain pending.

## Unit table

| Unit | Track | Status | Attempts | PR | Notes |
|---|---|---|---:|---|---|
| parallel-00-plan | setup | merged | 1 | https://github.com/flotilla-ai/flotilla/pull/104 | sources, state note, extension ledger, coverage script |
| planC | setup | merged | 1 | https://github.com/flotilla-ai/flotilla/pull/105 | Captain handoffs; BEYOND rows covered once |
| planV | setup | merged | 1 | https://github.com/flotilla-ai/flotilla/pull/107 | VM handoffs; VM rows covered once |
| parallel-01-seams | setup | merged | 1 | https://github.com/flotilla-ai/flotilla/pull/109 | migrations, MCP names, fence helper, image/eval seams |
| captain-02-fixtures | T2 | merged | 1 | https://github.com/flotilla-ai/flotilla/pull/111 | local Captain fixtures |
| captain-04-action-gate | T2 | merged | 1 | https://github.com/flotilla-ai/flotilla/pull/112 | kernel action gate |
| vms-02-quota-guard | T4 | merged | 1 | https://github.com/flotilla-ai/flotilla/pull/113 | compute quota guard |
| captain-05-research-fetch-search | T2 | merged | 1 | https://github.com/flotilla-ai/flotilla/pull/115 | research search/fetch |
| captain-06-memory-v2 | T2 | merged | 1 | https://github.com/flotilla-ai/flotilla/pull/116 | scoped memory |
| captain-03-computer-lifecycle | T2 | merged | 1 | https://github.com/flotilla-ai/flotilla/pull/117 | computer lifecycle |
| captain-08-fencing | T2 | merged | 1 | https://github.com/flotilla-ai/flotilla/pull/118 | untrusted fencing inventory |
| captain-09-citation-report | T2 | merged | 1 | https://github.com/flotilla-ai/flotilla/pull/119 | citation report checker |
| captain-07-computer-proxy | T2 | in-progress | 1 |  | local branch/testing |
| captain-10-audit | T2 | in-review | 1 | https://github.com/flotilla-ai/flotilla/pull/120 | audit page PR open |
| captain-11-skill-capture | T2 | in-progress | 1 |  | local branch/testing |

## Notes and surprises

- `docs/plan/PROGRESS.md` still says unblock-07 is in progress even though `unblock-07: issues web board (#102)` is the head squash merge. Treat the merged commit as newer measured state and the text as a stale progress update owned by the unblock run.
- Remote unblock branches `unblock-01` through `unblock-07` still exist, but their PRs are squash-merged on `flotilla/p1`. The active unblock branch/PR at orientation is `flotilla/unblock-08-pr-page-wiring` / PR #103.
- Several old phase-unit PRs remain open even though later squash-merged history contains their work. They are not unblock-owned and are not merge candidates for this run.
