# Parallel run progress

## Final summary

T2 Captain quality is settled: 13 rows done and 2 blocked on mehdi-owned integration decisions (`BEYOND-007`, `BEYOND-013`). T3 is blocked: the one-PR Devin CLI adapter cannot safely enforce owner identity, credential persistence, or catalog contracts inside its strict scope; PR #127 was closed unmerged and no Devin credential was used. T4 is settled: 9 rows done and 2 blocked on mehdi-owned integration decisions (`VM-007`, `VM-010`). `CAPTAIN-EXIT.md` and `VMS-EXIT.md` are merged; fixture evals pass locally, while real backend/vendor/Tailscale checks remain listed for mehdi.

## Next 3 actions

1. Mehdi decides whether to authorize focused integration in unblock-held runner/scheduler/computer files for `BEYOND-007`, `BEYOND-013`, and `VM-007`.
2. Mehdi decides the T3 architecture/terms question recorded in `docs/runlog/devin-cli.md`.
3. Mehdi runs the live checks listed in the exits: real webmail takeover, search key, Lima on Arch/Mac, Tailscale, and real-send approval.

Final merged state: vms-12, psync-5, and `PARALLEL-EXIT.md` are merged.

## T2 Captain quality

Done: BEYOND-001..006 except 003/004 live caveats, BEYOND-008..012, BEYOND-014, BEYOND-015. Blocked: BEYOND-007 evidence enforcement and BEYOND-013 production speed integration, both because correct integration points are unblock-held shared files and need mehdi's decision.

## T3 Devin CLI adapter

Blocked. PR #127 closed unmerged. Owner-identity enforcement, credential persistence/snapshot safety, and catalog-contract changes conflicted with the strict adapter-only scope. Terms decision remains mehdi's.

## T4 own-computer VMs

Done: VM-001..006, VM-008, VM-009, VM-011. Blocked: VM-007 runner execution integration and VM-010 web-shell ProcessTransport protocol seam. Fixture `make eval-vms` passes; real Lima/docker/Tailscale validation remains for mehdi.

## Unit table

See git PR history #104-#143 for unit-by-unit evidence; key terminal PRs: #132 captain-12, #135 captain-13, #137 captain-14, #138 captain-15, #140 captain-16, #136 vms-09, #139 vms-10, #141 vms-11, #143 vms-12.
