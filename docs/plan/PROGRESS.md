# Flotilla progress

Current phase: unblock exit. Units 01-52 are merged into `flotilla/p1`; the unblock run is complete.
Last unit: unblock-52-unblock-exit (merged). Unblock units merged or blocked: 52 of 52.
CAPY-208 redesign: plan merged in PR #202; 208-01 merged in PR #203; 208-02 merged in PR #204; 208-03-sidecar-orchestration in PR. CAPY-208 remains blocked until the proof/exit unit.
Unblock plan: `docs/plan/BLOCKED-TRIAGE.md`, `docs/plan/handoffs/README-unblock.md` (52 units).

## Rows by status

Counted in `docs/plan/PARITY.md`: done 592, blocked 1, needs-human-login 24, n-a 22, pending 0. Total rows 639. At the start of the unblock run (`f08de2a`): done 394, blocked 199, needs-human-login 24, n-a 22, pending 0 (639 rows).

- P1: 42 done, 0 blocked, 8 needs-human-login, 0 n-a, 0 pending
- P2: 337 done, 0 blocked, 16 needs-human-login, 0 n-a, 0 pending
- P3: 191 done, 1 blocked, 0 needs-human-login, 0 n-a, 0 pending
- P4: 22 done, 0 blocked, 0 needs-human-login, 0 n-a, 0 pending
- n/a: 0 done, 0 blocked, 0 needs-human-login, 22 n-a, 0 pending

## Unit table

| Unit | Status | Attempts | PR | Notes |
|---|---|---:|---|---|
| unblock-01-readme-quickstart | merged | 1+ | https://github.com/flotilla-ai/flotilla/pull/96 | merged into `flotilla/p1` after PR gates |
| unblock-02-web-composer-queue | merged | 1+ | https://github.com/flotilla-ai/flotilla/pull/97 | merged into `flotilla/p1` after PR gates |
| unblock-03-web-composer-cards | merged | 1+ | https://github.com/flotilla-ai/flotilla/pull/98 | merged into `flotilla/p1` after PR gates |
| unblock-04-web-settings-models | merged | 1+ | https://github.com/flotilla-ai/flotilla/pull/99 | merged into `flotilla/p1` after PR gates |
| unblock-05-web-captain-automations | merged | 1+ | https://github.com/flotilla-ai/flotilla/pull/100 | merged into `flotilla/p1` after PR gates |
| unblock-06-issues-web-list | merged | 1+ | https://github.com/flotilla-ai/flotilla/pull/101 | merged into `flotilla/p1` after PR gates |
| unblock-07-issues-web-board | merged | 1+ | https://github.com/flotilla-ai/flotilla/pull/102 | merged into `flotilla/p1` after PR gates |
| unblock-08-pr-page-wiring | merged | 1+ | https://github.com/flotilla-ai/flotilla/pull/103 | merged into `flotilla/p1` after PR gates |
| unblock-09-pr-review-mentions | merged | 1+ | https://github.com/flotilla-ai/flotilla/pull/106 | merged into `flotilla/p1` after PR gates |
| unblock-10-agent-tools | merged | 1+ | https://github.com/flotilla-ai/flotilla/pull/114 | merged into `flotilla/p1` after PR gates |
| unblock-11-captain-lifecycle | merged | 1+ | https://github.com/flotilla-ai/flotilla/pull/121 | merged into `flotilla/p1` after PR gates |
| unblock-12-background-model | merged | 1+ | https://github.com/flotilla-ai/flotilla/pull/128 | merged into `flotilla/p1` after PR gates |
| unblock-13-machine-jobs | merged | 1+ | https://github.com/flotilla-ai/flotilla/pull/142 | merged into `flotilla/p1` after PR gates |
| unblock-14-review-machine | merged | 1+ | https://github.com/flotilla-ai/flotilla/pull/147 | merged into `flotilla/p1` after PR gates |
| unblock-15-env-pool-machine | merged | 1+ | https://github.com/flotilla-ai/flotilla/pull/148 | merged into `flotilla/p1` after PR gates |
| unblock-16-forks-and-side-chat | merged | 1+ | https://github.com/flotilla-ai/flotilla/pull/149 | merged into `flotilla/p1` after PR gates |
| unblock-17-org-core | merged | 1+ | https://github.com/flotilla-ai/flotilla/pull/165 | merged into `flotilla/p1` after PR gates |
| unblock-18-org-admin | merged | 1+ | https://github.com/flotilla-ai/flotilla/pull/166 | merged into `flotilla/p1` after PR gates |
| unblock-19-shared-projects | merged | 1+ | https://github.com/flotilla-ai/flotilla/pull/167 | merged into `flotilla/p1` after PR gates |
| unblock-20-org-models | merged | 1+ | https://github.com/flotilla-ai/flotilla/pull/168 | merged into `flotilla/p1` after PR gates |
| unblock-21-viewers | merged | 1+ | https://github.com/flotilla-ai/flotilla/pull/169 | merged into `flotilla/p1` after PR gates |
| unblock-22-pwa-push-docs | merged | 1+ | https://github.com/flotilla-ai/flotilla/pull/170 | merged into `flotilla/p1` after PR gates |
| unblock-23-gemini-plugin-verify | merged | 1+ | https://github.com/flotilla-ai/flotilla/pull/171 | merged into `flotilla/p1` after PR gates |
| unblock-24-github-gpg-depreader | merged | 1+ | https://github.com/flotilla-ai/flotilla/pull/172 | merged into `flotilla/p1` after PR gates |
| unblock-25-vendor-connectors | merged | 1+ | https://github.com/flotilla-ai/flotilla/pull/173 | merged into `flotilla/p1` after PR gates |
| unblock-26-sso-oidc-saml | merged | 1+ | https://github.com/flotilla-ai/flotilla/pull/174 | merged into `flotilla/p1` after PR gates |
| unblock-27-two-step | merged | 1+ | https://github.com/flotilla-ai/flotilla/pull/175 | merged into `flotilla/p1` after PR gates |
| unblock-28-oidc-issuer | merged | 1+ | https://github.com/flotilla-ai/flotilla/pull/176 | merged into `flotilla/p1` after PR gates |
| unblock-29-cloud-federation | merged | 1+ | https://github.com/flotilla-ai/flotilla/pull/177 | merged into `flotilla/p1` after PR gates |
| unblock-30-dictation | merged | 1+ | https://github.com/flotilla-ai/flotilla/pull/178 | merged into `flotilla/p1` after PR gates |
| unblock-31-pr-advanced | merged | 1+ | https://github.com/flotilla-ai/flotilla/pull/179 | merged into `flotilla/p1` after PR gates |
| unblock-32-visual-check | merged | 1+ | https://github.com/flotilla-ai/flotilla/pull/181 | merged into `flotilla/p1` after PR gates |
| unblock-33-runner-device-plane | merged | 1+ | https://github.com/flotilla-ai/flotilla/pull/182 | merged into `flotilla/p1` after PR gates |
| unblock-34-device-execution | merged | 1+ | https://github.com/flotilla-ai/flotilla/pull/183 | merged into `flotilla/p1` after PR gates |
| unblock-35-device-resilience | merged | 1+ | https://github.com/flotilla-ai/flotilla/pull/184 | merged into `flotilla/p1` after PR gates |
| unblock-36-byom-transfer-installers | merged | 1+ | https://github.com/flotilla-ai/flotilla/pull/185 | merged into `flotilla/p1` after PR gates |
| unblock-37-thread-image-tools | merged | 1+ | https://github.com/flotilla-ai/flotilla/pull/180 | merged into `flotilla/p1` after PR gates |
| unblock-38-desktop-stream-transfer | merged | 1+ | https://github.com/flotilla-ai/flotilla/pull/186 | merged into `flotilla/p1` after PR gates |
| unblock-39-slack-connector | merged | 1+ | https://github.com/flotilla-ai/flotilla/pull/187 | merged into `flotilla/p1` after PR gates |
| unblock-40-slack-commands | merged | 1+ | https://github.com/flotilla-ai/flotilla/pull/188 | merged into `flotilla/p1` after PR gates |
| unblock-41-slack-tools-read | merged | 1+ | https://github.com/flotilla-ai/flotilla/pull/191 | merged into `flotilla/p1` after PR gates |
| unblock-42-slack-pr-cards | merged | 1+ | https://github.com/flotilla-ai/flotilla/pull/192 | merged into `flotilla/p1` after PR gates |
| unblock-43-linear-connector | merged | 1+ | https://github.com/flotilla-ai/flotilla/pull/189 | merged into `flotilla/p1` after PR gates |
| unblock-44-linear-sync | merged | 1+ | https://github.com/flotilla-ai/flotilla/pull/194 | merged into `flotilla/p1` after PR gates |
| unblock-45-phones-provider | merged | 1+ | https://github.com/flotilla-ai/flotilla/pull/190 | merged into `flotilla/p1` after PR gates |
| unblock-46-phones-builds-control | merged | 1+ | https://github.com/flotilla-ai/flotilla/pull/193 | merged into `flotilla/p1` after PR gates |
| unblock-47-automation-vendor-triggers | merged | 1+ | https://github.com/flotilla-ai/flotilla/pull/199 | merged into `flotilla/p1` after PR gates |
| unblock-48-automation-principal | merged | 1+ | https://github.com/flotilla-ai/flotilla/pull/195 | merged into `flotilla/p1` after PR gates |
| unblock-49-desktop-shell | merged | 1+ | https://github.com/flotilla-ai/flotilla/pull/196 | merged into `flotilla/p1` after PR gates |
| unblock-50-desktop-transfer | merged | 1+ | https://github.com/flotilla-ai/flotilla/pull/197 | merged into `flotilla/p1` after PR gates |
| unblock-51-slack-linear-tails | merged | 1+ | https://github.com/flotilla-ai/flotilla/pull/198 | merged into `flotilla/p1` after PR gates |
| unblock-52-unblock-exit | merged | 1 | https://github.com/flotilla-ai/flotilla/pull/200 | final unblock exit audit and live-check handoff |

## Next 3 actions

1. Human vendor-login live checks listed in `docs/runlog/UNBLOCK-EXIT.md`.
2. Decide the one remaining CAPY-208 machine-isolation design question.
3. Review `flotilla/p1` manually before any future merge decision; never merge it automatically.

## Final summary

Rows at the original unblock baseline: done 394; blocked 199; needs-human-login 24; n-a 22; pending 0. Current rows: done 592; blocked 1; needs-human-login 24; n-a 22; pending 0. P2: 337 done, 0 blocked, 16 needs-human-login. P3: 191 done, 1 blocked. P4: 22 done, 0 blocked.

The only remaining blocked row is CAPY-208. It needs a security/design decision: relax pool isolation for an explicit machine option or redesign machine runtime/sidecar orchestration; measured rootless Docker inside the current nested runtime fails because user-namespace UID mapping is not permitted.

Safety audit: no secrets were committed; `.env.example` contains names only; no AGPL/GPL/SSPL dependency was added; `main` was never pushed or merged; `flotilla/p1` moved only through squash-merged PRs during this unblock run.

`flotilla/p1` is not ready to merge to `main` as complete parity because CAPY-208 remains blocked and live vendor behavior remains unverified. It is ready for human review with a complete row-level ledger and explicit live-check list.
