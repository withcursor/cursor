# Flotilla progress

Current phase: unblock run (clearing the 199 rows that were `blocked` at `f08de2a`). Units run serially in the parent session (no child sessions: no free/SWE 2.1 child mode can be selected).
Last unit: unblock-47-automation-vendor-triggers (in PR). Unblock units merged or blocked: 42 of 52; unblock-47-automation-vendor-triggers in PR.
Unblock plan: `docs/plan/BLOCKED-TRIAGE.md`, `docs/plan/handoffs/README-unblock.md` (52 units).

## Row counts

Counted in `docs/plan/PARITY.md`: done 568, blocked 16, needs-human-login 24, n-a 22, pending 0. At the start of the unblock run: done 394, blocked 199, needs-human-login 24, n-a 22, pending 0.

## Unit table

| Unit | Status | Attempts | PR | Notes |
|---|---|---:|---|---|
| phase1 units 01-17 | merged | 1+ | see phase-1 summary below | compose, fake thread, cost and budget approval proven |
| plan-p234 / plan2 | merged | 1 | https://github.com/flotilla-ai/flotilla/pull/19 / https://github.com/flotilla-ai/flotilla/pull/23 | run rules, parity ledger, 37 phase-2 handoffs |
| phase1fix-01. unblock-41 gates
2. unblock-42
3. unblock-43

Do not merge `flotilla/p1` into `main`.

## Phase 1 summary (preserved)

Phase 1 units 01-17 are integrated on `flotilla/p1`. Proven: `make check`, compose health `ok`, first-run admin setup/login, a fake Docker-backed thread completing with events/cost, and a low-budget fake thread pausing with an approval. Not proven live: vendor CLIs/logins, real GitHub PR/webhook/autofix, end-to-end egress/preview/Captain relay, scheduler restart recovery. Detailed evidence: `docs/runlog/P1-EXIT.md`.

## Blocked units

None as whole units. Row-level blocked items are recorded in `docs/plan/PARITY.md` and unit runlogs.

## Unverified items

- phase2-36: machine cost uses runner type `pool` until phase2-12 machine core stamps sizes; no browser e2e for `/usage`; real vendor run-out detection (CAPY-333) still needs human login. See `docs/runlog/phase2-36.md`.

See `docs/runlog/P1-EXIT.md` and phase-2 runlogs (phase2-33: `docs/runlog/phase2-33.md`). Live vendor, GitHub, device, paired-machine and vendor-login behavior remains `needs-human-login` or unverified where marked.


## Final summary

Rows at the original unblock baseline: done 394; blocked 199; needs-human-login 24; n-a 22; pending 0. Current rows: done 568; blocked 16; needs-human-login 24; n-a 22; pending 0. P2: 337 done, 0 blocked, 16 needs-human-login. P3: 173 done, 10 blocked. P4: 16 done, 6 blocked.

Blocked causes are grouped in `docs/runlog/P3-EXIT.md` and `docs/runlog/P4-EXIT.md`; exact row-level causes are in `docs/plan/PARITY.md`. The large groups are external Slack/Linear/vendor connectors, cloud phones/OIDC/SSO, desktop/mobile runtimes, organization administration, advanced issue/PR UI, and deeper model/machine integrations.

Live checks for a human with vendor logins: configure each vendor connector or provider named in a `needs-human-login` row, run its row-specific command from the corresponding unit runlog, then perform one end-to-end thread/action in the web UI. No live vendor behavior is claimed by this run.

Safety audit: no secrets were committed; `.env.example` contains names only; no AGPL/GPL/SSPL dependency was added; `main` was never pushed or merged; after the phase-2 rules took effect, `flotilla/p1` moved only through squash-merged PRs.

`flotilla/p1` is **not** ready to open against `main` as a complete Capy-parity implementation because 16 rows remain blocked. It is ready for human review as a large foundational implementation with an explicit, complete parity ledger.
