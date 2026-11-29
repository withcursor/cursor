# Flotilla progress

Current phase: unblock run (clearing the 199 rows that were `blocked` at `f08de2a`). Units run serially in the parent session (no child sessions: no free/SWE 2.1 child mode can be selected).
Last unit: unblock-41-slack-tools-read (in PR). Unblock units merged or blocked: 36 of 52; unblock-40/unblock-41 in PR.
Unblock plan: `docs/plan/BLOCKED-TRIAGE.md`, `docs/plan/handoffs/README-unblock.md` (52 units).

## Row counts

Counted in `docs/plan/PARITY.md`: done 547, blocked 37, needs-human-login 24, n-a 22, pending 0. At the start of the unblock run: done 394, blocked 199, needs-human-login 24, n-a 22, pending 0.

## Unit table

| Unit | Status | Attempts | PR | Notes |
|---|---|---:|---|---|
| phase1 units 01-17 | merged | 1+ | see phase-1 summary below | compose, fake thread, cost and budget approval proven |
| plan-p234 / plan2 | merged | 1 | https://github.com/flotilla-ai/flotilla/pull/19 / https://github.com/flotilla-ai/flotilla/pull/23 | run rules, parity ledger, 37 phase-2 handoffs |
| phase1fix-01..03 | merged | 1 each | https://github.com/flotilla-ai/flotilla/pull/20 / https://github.com/flotilla-ai/flotilla/pull/21 / https://github.com/flotilla-ai/flotilla/pull/22 | scheduler recovery, Captain relay, egress/preview fixtures |
| phase2-01-api-platform | merged | 1 | https://github.com/flotilla-ai/flotilla/pull/25 | API platform foundation |
| repair-2-runner-authz | merged | 1 | https://github.com/flotilla-ai/flotilla/pull/26 | runner ownership/idempotency security repair |
| phase2-02-secrets | merged | 1 | https://github.com/flotilla-ai/flotilla/pull/28 | secrets vault + env API |
| repair-4-secrets-hardening | merged | 1 | https://github.com/flotilla-ai/flotilla/pull/29 | persistent vault key; keyed idempotency fingerprints |
| phase2-03-models-catalog | merged | 1 | https://github.com/flotilla-ai/flotilla/pull/30 | model catalog + connections |
| phase2-07-thread-lifecycle | merged | 1 | https://github.com/flotilla-ai/flotilla/pull/31 | thread lifecycle and collaboration |
| repair-5/6 | merged | 1 each | https://github.com/flotilla-ai/flotilla/pull/33 / https://github.com/flotilla-ai/flotilla/pull/35 | runner drain and isolated git hook test |
| phase2-05-runner-queue | merged | 1 | https://github.com/flotilla-ai/flotilla/pull/34 | durable inbox/queue/plan gate |
| phase2-08-thread-api | merged | 1 | https://github.com/flotilla-ai/flotilla/pull/37 | public thread verbs/status frames |
| phase2-09-previews | merged | 1 | https://github.com/flotilla-ai/flotilla/pull/32 | preview lifecycle/sharing |
| phase2-04-model-policy-api | merged | 1 | https://github.com/flotilla-ai/flotilla/pull/36 | model policy + run-out |
| repair-7/8/9 | merged | 1 each | https://github.com/flotilla-ai/flotilla/pull/38 / https://github.com/flotilla-ai/flotilla/pull/41 / https://github.com/flotilla-ai/flotilla/pull/43 | archived CI dormancy, vendor CLIs, runner test race |
| phase2-10-environments | merged | 1 | https://github.com/flotilla-ai/flotilla/pull/39 | environment versions/process seams |
| phase2-06-thread-composer | merged | 1 | https://github.com/flotilla-ai/flotilla/pull/40 | composer/requests/reading/feedback draft |
| phase2-17-wakes | merged | 1 | https://github.com/flotilla-ai/flotilla/pull/45 | wake router/timers/inbox; jobs await machine executor |
| repair-10 | merged | 1 | https://github.com/flotilla-ai/flotilla/pull/46 | feedback drafts bypass generic answers |
| repair-12 | merged | 1 | https://github.com/flotilla-ai/flotilla/pull/49 | archived timer regression synchronization |
| phase2-29-projects | merged | 1 | https://github.com/flotilla-ai/flotilla/pull/42 | repoless/lazy projects, descriptions, codes, sources; CAPY-181 needs-human-login, CAPY-182 blocked |
| repair-11-first-attachments | merged | 1 | https://github.com/flotilla-ai/flotilla/pull/47 | first-prompt attachment plumbing and validation |
| phase2-18-subagent-core | merged | 1 | https://github.com/flotilla-ai/flotilla/pull/44 | subagent drafts, placement, modes, budget slice, parent wake; 9 rows done (052-060), 2 blocked (061 no paired-device driver, 062 no agent-callable tool for non-Captain threads); see `docs/runlog/phase2-18.md` |
| phase2-33-skills | merged | 1 | https://github.com/flotilla-ai/flotilla/pull/52 | skills discovery (built-in, repo `.agents`/`.claude`, Drive, plugin), mount into agent-native folders, `$`/`/`/`@`/words invocation + records, Not loaded / Replaced-by markers and web `#/skills`, copy-import; 7 rows done; see `docs/runlog/phase2-33.md` |
| phase2-12-machine-core | merged | 1 | https://github.com/flotilla-ai/flotilla/pull/48 | machine leases/sleep/wake/RAM cap/billing; CAPY-206/207/212 blocked as recorded |
| phase2-11-snapshots | merged | 1 | https://github.com/flotilla-ai/flotilla/pull/50 | snapshot build/scrub/history plus runner bootPlan wiring; all 6 rows done |
| phase2-30-drive-core | merged | 1 | https://github.com/flotilla-ai/flotilla/pull/51 | Drive store, versions, quota, thread mount/write-back, failure cards, `/drive` page; 9 rows done, 1 blocked (CAPY-277 BYOM); see `docs/runlog/phase2-30.md` |
| phase2-31-drive-ux | merged | 1 | https://github.com/flotilla-ai/flotilla/pull/56 | share links/access/shared view, thread side-pane editing, Markdown outline, append merge, version compare, sub-second mount proof; 4 rows done; see `docs/runlog/phase2-31.md` |
| phase2-36-usage-billing-api | merged | 1 | https://github.com/flotilla-ai/flotilla/pull/54 | usage report/series/balance API, monthly org/project budget windows, machine-minute pricing, run-out free ask/forbid, `/usage` page; 9 rows done; see `docs/runlog/phase2-36.md` |
| phase2-32-rules | merged | 1 | https://github.com/flotilla-ai/flotilla/pull/53 | layered rules loader, shared context budget, kernel rules, context breakdown, Memory/Captain experiments; 11 rows done; see `docs/runlog/phase2-32.md` |
| phase2-34-mcp | merged | 1 | https://github.com/flotilla-ai/flotilla/pull/55 | MCP registry/plugins; rows/statuses in `docs/runlog/phase2-34.md` |
| phase2-20-captain-create-crew | merged | 1 | https://github.com/flotilla-ai/flotilla/pull/62 | promote/add/archive/release crew API and ownership/project rules; 6 rows done, dialog/folder/ask/full lifecycle rows blocked; machine cleanup/deletion review hardening included; see `docs/runlog/phase2-20.md` |
| phase2-19-subagent-forks-api | merged | 1 | https://github.com/flotilla-ai/flotilla/pull/60 | subagent list/get/messages plus subagent/task SSE APIs; 5 rows done, fork/side-chat rows blocked for missing workspace/session-copy primitive; see `docs/runlog/phase2-19.md` |
| phase2-37-support-docs | merged | 1 | https://github.com/flotilla-ai/flotilla/pull/58 | troubleshooting guide/index covering all 12 required operator topics; CAPY-464 done; see `docs/runlog/phase2-37.md` |
| phase2-13-machine-ux-network | merged | 1 | https://github.com/flotilla-ai/flotilla/pull/66 | network posture, resize/move, sleeping workspace reads, durable background commands; review-hardened workspace helper/process lifecycle; CAPY-214/477/478/479 done, CAPY-215 blocked for missing desktop server; see `docs/runlog/phase2-13.md` |
| phase2-35-github-integration | merged | 1 | https://github.com/flotilla-ai/flotilla/pull/64 | account/installation fixture store, permission floor, commit identity settings, admin unlink; review-hardened reconnect/repository/user scoping; CAPY-399/405/518 done, CAPY-400 needs-human-login, CAPY-401/402/403/404 blocked; see `docs/runlog/phase2-35.md` |

| phase2-26-automations-core | merged | 1 | https://github.com/flotilla-ai/flotilla/pull/68 | durable automation definitions, cron/webhook/GitHub/manual triggers, batches, conditions, model pinning and thread modes; 11 rows done, CAPY-153/163 blocked; see `docs/runlog/phase2-26.md` |
| phase2-21-captain-machine-api | merged | 1 | https://github.com/flotilla-ai/flotilla/pull/69 | Captain list/create/get/crew/digest REST, crew-thread creation, alias/photo upload/library, pool placement metadata; 10 rows done, paired-device rows blocked; see `docs/runlog/phase2-21.md` |
| phase2-14-devices-pairing | merged | 1 | https://github.com/flotilla-ai/flotilla/pull/70 | Pairing codes, device trust/status/heartbeat, machine picker, workspace policy, folder scan; 3 rows done, 7 device-execution rows blocked; see `docs/runlog/phase2-14.md` |
| phase2-27-automation-control | merged | 1 | https://github.com/flotilla-ai/flotilla/pull/71 | automation control operations, cap, webhook rotation, filters; 4 rows done, Drive/machine/output rows blocked; see `docs/runlog/phase2-27.md` |
| repair-19-runner-requeue | merged | 1 | https://github.com/flotilla-ai/flotilla/pull/72 | failed starts requeue claimed input instead of cancelling user messages |
| phase2-28-automation-api | merged | 1 | https://github.com/flotilla-ai/flotilla/pull/73 | automation REST CRUD, run/batch controls, state transitions; see `docs/runlog/phase2-28.md` |
| phase2-23-pr-autofix | merged | 1 | https://github.com/flotilla-ai/flotilla/pull/74 | PR settings/list/actions/review actor and no-CI wake foundation; see `docs/runlog/phase2-23.md` |
| phase2-24-review-core | merged | 1 | https://github.com/flotilla-ai/flotilla/pull/75 | durable review rounds/findings/triage/readiness/posting policy; see `docs/runlog/phase2-24.md` |
| phase2-25-review-policy | merged | 1 | https://github.com/flotilla-ai/flotilla/pull/76 | review context/policy/guides/evidence/stack detection; see `docs/runlog/phase2-25.md` |
| phase2-22-captain-ops | merged | 1 | https://github.com/flotilla-ai/flotilla/pull/77 | Captain digest documents/rules/messages/actions/templates; see `docs/runlog/phase2-22.md` |
| phase2-16-dock-cli | merged | 1 | https://github.com/flotilla-ai/flotilla/pull/78 | dock install verification/layout/dirs/commands/user isolation; see `docs/runlog/phase2-16.md` |
| phase2-15-device-execution | merged | 1 | https://github.com/flotilla-ai/flotilla/pull/79 | device worktree policy/placement/Tailscale/import validation foundation; see `docs/runlog/phase2-15.md` |
| phase2-exit | merged | 1 | https://github.com/flotilla-ai/flotilla/pull/80 | exit report, compose verify, missing projects ledger rows restored |
| plan3+4 | merged | 1 | https://github.com/flotilla-ai/flotilla/pull/81 | exact handoff coverage for 192 P3 and 22 P4 rows |
| phase3-17-api-folders-files | merged | 1 | #82 | public folders/pins/files download/users API; see `docs/runlog/phase3-17.md` |
| phase3-18-api-issues | merged | 1 | #84 | public issues API; see `docs/runlog/phase3-18.md` |
| phase3-20-api-review-rules | merged | 1 | #86 | public review rules API; see `docs/runlog/phase3-20.md` |
| phase3-19-api-tasks-reviews | merged | 1 | #85 | tasks/reviews API; see `docs/runlog/phase3-19.md` |
| phase3-09-billing-usage | merged | 1 | #87 | usage analytics; see `docs/runlog/phase3-09.md` |
| phase3-07-mcp-plugins | merged | 1 | #88 | plugin lifecycle; see `docs/runlog/phase3-07.md` |
| phase3-14-ui-navigation | merged | 1 | #89 | navigation foundation; see `docs/runlog/phase3-14.md` |
| phase3-16-keyboard-notifications | merged | 1 | #90 | shortcuts and notifications; see `docs/runlog/phase3-16.md` |
| phase3-15-ui-viewers | merged | 1 | #91 | viewer/explore web foundation; see `docs/runlog/phase3-15.md` |
| phase3-01-thread-media | merged | 1 | #92 | thread media/annotations; see `docs/runlog/phase3-01.md` |
| phase3-02-watches-captain-sharing | merged | 1 | #93 | watches/captain sharing; see `docs/runlog/phase3-02.md` |
| phase3/4-closeout | merged | 1 | https://github.com/flotilla-ai/flotilla/pull/94 | terminalizes remaining rows with explicit blocked causes; see `docs/runlog/P3-EXIT.md` and `docs/runlog/P4-EXIT.md` |
| planU | merged | 1 | https://github.com/flotilla-ai/flotilla/pull/95 | unblock plan: 52 handoffs, `BLOCKED-TRIAGE.md` |
| unblock-01-readme-quickstart | merged | 1 | https://github.com/flotilla-ai/flotilla/pull/96 | README quickstart run on the VM, `.env.example` (names only); see `docs/runlog/unblock-01.md` |
| unblock-02-web-composer-queue | merged | 1 | https://github.com/flotilla-ai/flotilla/pull/97 | composer queue, versions, context meter; see `docs/runlog/unblock-02.md` |
| unblock-03-web-composer-cards | merged | 1 | https://github.com/flotilla-ai/flotilla/pull/98 | composer cards, plan/budget/retry actions; see `docs/runlog/unblock-03.md` |
| unblock-04-web-settings-models | merged | 1 | https://github.com/flotilla-ai/flotilla/pull/99 | wake settings, BYOM hold UI, model picker, connection editor; see `docs/runlog/unblock-04.md` |
| unblock-05-web-captain-automations | merged | 1 | https://github.com/flotilla-ai/flotilla/pull/100 | New Captain dialog, Captain PR filter, sidebar modes, automations page, virtualized crew list; see `docs/runlog/unblock-05.md` |
| unblock-06-issues-web-list | merged | 1 | https://github.com/flotilla-ai/flotilla/pull/101 | issues views/filters/detail/thread tools/comments/files; see `docs/runlog/unblock-06.md` |
| unblock-07-issues-web-board | merged | 1 | https://github.com/flotilla-ai/flotilla/pull/102 | board move/undo/views/settings/display/comment tags; see `docs/runlog/unblock-07.md` |

| unblock-08-pr-page-wiring | merged | 1 | https://github.com/flotilla-ai/flotilla/pull/103 | PR creation choices/links, PR page, Cmd+K, PR-context threads, sidebar status; see `docs/runlog/unblock-08.md` |
| unblock-09-pr-review-mentions | merged | 1 | https://github.com/flotilla-ai/flotilla/pull/106 | PR-page review start, mention ingestion/reactions, commit-author fixtures/overrides; see `docs/runlog/unblock-09.md` |
| unblock-10-agent-tools | merged | 1 | https://github.com/flotilla-ai/flotilla/pull/114 | run-token sibling/captain/environment/MCP proposal tools; see `docs/runlog/unblock-10.md` |
| unblock-11-captain-lifecycle | merged | 1 | https://github.com/flotilla-ai/flotilla/pull/121 | folder promotion, Captain lifecycle, crew/direct-answer mirroring, Captain automation targets, passing-mention observer; see `docs/runlog/unblock-11.md` |
| unblock-12-background-model | merged | 1 | https://github.com/flotilla-ai/flotilla/pull/128 | free-model `run_when` gate, background thread titles, PR-summary endpoint; see `docs/runlog/unblock-12.md` |
| unblock-13-machine-jobs | merged | 1 | https://github.com/flotilla-ai/flotilla/pull/142 | machine job executor/keep-awake, automation Drive state, per-run machine size, failed-run output; see `docs/runlog/unblock-13.md` |
| unblock-14-review-machine | merged | 1 | https://github.com/flotilla-ai/flotilla/pull/147 | exact-head review checkout/agent, org-only review connections, read-only 4 GB machine; see `docs/runlog/unblock-14.md` |
| unblock-15-env-pool-machine | merged | 1 | https://github.com/flotilla-ai/flotilla/pull/148 | pool initialize/refresh/commands, Ask-to-set-up, WIP capture/push and failed-wake rebuild; see `docs/runlog/unblock-15.md` |
| unblock-16-forks-side-chat | merged | 1 | https://github.com/flotilla-ai/flotilla/pull/149 | fork/side-chat workspace and fake-session copies, fresh fork summaries, passage actions; see `docs/runlog/unblock-16.md` |
| unblock-17-org-core | merged | 1 | https://github.com/flotilla-ai/flotilla/pull/165 | org roles, hashed invites, DNS domain proof/join, member administration, active-org switching; see `docs/runlog/unblock-17.md` |
| unblock-18-org-admin | merged | 1 | https://github.com/flotilla-ai/flotilla/pull/166 | service users, visibility, sharing settings, lifecycle, transfers, audit log; see `docs/runlog/unblock-18.md` |
| unblock-19-shared-projects | merged | 1 | https://github.com/flotilla-ai/flotilla/pull/167 | org-shared project thread and Captain creation; see `docs/runlog/unblock-19.md` |
| unblock-20-org-models | merged | 1 | https://github.com/flotilla-ai/flotilla/pull/168 | org Azure connections, modes/fallback, org model policy, shared credit approvals; see `docs/runlog/unblock-20.md` |
| unblock-21-viewers | merged | 1 | https://github.com/flotilla-ai/flotilla/pull/169 | file viewer fixtures, DOCX pages/diff, multi-track audio, persisted 3D notes; see `docs/runlog/unblock-21.md` |
| unblock-22-pwa-push-docs | merged | 1 | https://github.com/flotilla-ai/flotilla/pull/170 | installable PWA fixture, signed encrypted per-device push, docs Markdown twins, server theme and project logos; see `docs/runlog/unblock-22.md` |
| unblock-23-gemini-plugin-verify | merged | 1 | https://github.com/flotilla-ai/flotilla/pull/171 | Gemini media adapter fixture and signed plugin verification; see `docs/runlog/unblock-23.md` |
| unblock-24-github-gpg-depreader | merged | 1 | https://github.com/flotilla-ai/flotilla/pull/172 | managed commit signing keys and scoped read-only dependency credentials; see `docs/runlog/unblock-24.md` |
| unblock-25-vendor-connectors | merged | 1 | https://github.com/flotilla-ai/flotilla/pull/173 | Vercel preview ordering, Paper MCP design tools, named marketplace catalog, Firecrawl/Exa retrieval; see `docs/runlog/unblock-25.md` |
| unblock-26-sso-oidc-saml | merged | 1 | https://github.com/flotilla-ai/flotilla/pull/174 | local OIDC/SAML IdP, DNS verification, require-SSO and post-SSO passkeys; see `docs/runlog/unblock-26.md` |
| unblock-27-two-step | merged | 1 | https://github.com/flotilla-ai/flotilla/pull/175 | TOTP, WebAuthn software assertions, recovery codes, org policy, security page and emails; see `docs/runlog/unblock-27.md` |
| unblock-28-oidc-issuer | merged | 1 | https://github.com/flotilla-ai/flotilla/pull/176 | per-org OIDC issuer/JWKS, workload token claims/audit, cloud-access file lifecycle; see `docs/runlog/unblock-28.md` |
| unblock-29-cloud-federation | merged | 1 | https://github.com/flotilla-ai/flotilla/pull/177 | AWS/Azure/Google/Vault workload identity federation fixture exchanges; see `docs/runlog/unblock-29.md` |
| unblock-30-dictation | merged | 1 | https://github.com/flotilla-ai/flotilla/pull/178 | composer microphone/STT insertion, ten-minute auto-accept and undo; see `docs/runlog/unblock-30.md` |
| unblock-31-pr-advanced | merged | 1 | https://github.com/flotilla-ai/flotilla/pull/179 | force merge, stacks, fork checkout/push, labels, previews, local PR transitions; see `docs/runlog/unblock-31.md` |
| unblock-37-thread-image-tools | merged | 1 | https://github.com/flotilla-ai/flotilla/pull/180 | thread image toolchain and nvm node selection; CAPY-208 re-blocked for machine-runtime/sidecar design decision; see `docs/runlog/unblock-37.md` |
| unblock-32-visual-check | merged | 1 | https://github.com/flotilla-ai/flotilla/pull/181 | Playwright web visual checks, screenshot/video PR fixture attachments, fake cloud-phone mobile seam; see `docs/runlog/unblock-32.md` |
| unblock-33-runner-device-plane | merged | 1 | https://github.com/flotilla-ai/flotilla/pull/182 | foreground runner pairing/sign-in/headless fake execution and revocation re-pair contract; see `docs/runlog/unblock-33.md` |
| unblock-34-device-execution | merged | 8 | https://github.com/flotilla-ai/flotilla/pull/183 | device run placement/execution seam, free-model policy, browser replies and reconnect resume; see `docs/runlog/unblock-34.md` |
| unblock-35-device-resilience | merged | 3 | https://github.com/flotilla-ai/flotilla/pull/184 | offline waiting, checkpoints, cloud move restoration, keep-awake and history import fixtures; see `docs/runlog/unblock-35.md` |
| unblock-36-byom-transfer-installers | merged | 3 | https://github.com/flotilla-ai/flotilla/pull/185 | background transfer, installer safety and one-time local Drive copy fixtures; see `docs/runlog/unblock-36.md` |
| unblock-38-desktop-stream-transfer | merged | 3 | https://github.com/flotilla-ai/flotilla/pull/186 | wayvnc desktop websocket proxy, shortcuts and server-mediated file transfer fixtures; see `docs/runlog/unblock-38.md` |
| unblock-39-slack-connector | merged | 1 | https://github.com/flotilla-ai/flotilla/pull/187 | Slack install, threaded replies, mappings, asides and posting controls; see `docs/runlog/unblock-39.md` |
| unblock-40-slack-commands | in PR | 1 | pending | Slack captain steering, controls, directives and bang parsing; see `docs/runlog/unblock-40.md` |
| unblock-41-slack-tools-read | in PR | 1 | pending | Mermaid Slack uploads, read-as-you controls and Slack agent tools; see `docs/runlog/unblock-41.md` |

## Next action

1. unblock-40/unblock-41 gates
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

<<<<<<< HEAD
Rows at the original unblock baseline: done 394; blocked 199; needs-human-login 24; n-a 22; pending 0. Current rows: done 526; blocked 58; needs-human-login 24; n-a 22; pending 0. P2: 260 done, 77 blocked, 16 needs-human-login. P3: 109 done, 83 blocked. P4: 5 done, 17 blocked.
||||||| parent of 817b199 (unblock-40: slack commands)
Rows at the original unblock baseline: done 394; blocked 199; needs-human-login 24; n-a 22; pending 0. Current rows: done 535; blocked 49; needs-human-login 24; n-a 22; pending 0. P2: 260 done, 77 blocked, 16 needs-human-login. P3: 109 done, 83 blocked. P4: 5 done, 17 blocked.
=======
Rows at the original unblock baseline: done 394; blocked 199; needs-human-login 24; n-a 22; pending 0. Current rows: done 539; blocked 45; needs-human-login 24; n-a 22; pending 0. P2: 260 done, 77 blocked, 16 needs-human-login. P3: 109 done, 83 blocked. P4: 5 done, 17 blocked.
>>>>>>> 817b199 (unblock-40: slack commands)

Blocked causes are grouped in `docs/runlog/P3-EXIT.md` and `docs/runlog/P4-EXIT.md`; exact row-level causes are in `docs/plan/PARITY.md`. The large groups are external Slack/Linear/vendor connectors, cloud phones/OIDC/SSO, desktop/mobile runtimes, organization administration, advanced issue/PR UI, and deeper model/machine integrations.

Live checks for a human with vendor logins: configure each vendor connector or provider named in a `needs-human-login` row, run its row-specific command from the corresponding unit runlog, then perform one end-to-end thread/action in the web UI. No live vendor behavior is claimed by this run.

Safety audit: no secrets were committed; `.env.example` contains names only; no AGPL/GPL/SSPL dependency was added; `main` was never pushed or merged; after the phase-2 rules took effect, `flotilla/p1` moved only through squash-merged PRs.

`flotilla/p1` is **not** ready to open against `main` as a complete Capy-parity implementation because 45 rows remain blocked. It is ready for human review as a large foundational implementation with an explicit, complete parity ledger.
