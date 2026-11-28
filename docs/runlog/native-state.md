# Native run state

Date: 2026-11-28. Head: `db1d88b` (`flotilla/p1`).

## Orientation results

- `pnpm install --frozen-lockfile`: measured exit 0.
- `make check`: measured exit 0. Tail:

```text
 caught but never used. help: Consider handling this error.
apps/server lint: src/skill-capture/index.ts:39:113: warning unicorn(no-useless-fallback-in-spread): Empty fallbacks in spreads are unnecessary help: Spreading falsy values in object literals won't add any unexpected properties, so it's unnecessary to add an empty object as fallback.
apps/server lint: src/captain-ops/index.ts:20:756: warning eslint(no-unused-vars): Variable 'x' is declared but never used. Unused variables should start with a '_'. help: Consider removing this declaration.
apps/server lint: src/done-gate/index.ts:16:32: warning unicorn(prefer-string-starts-ends-with): Prefer String#startsWith over a regex with a caret. help: Replace `/^https:\/\//.test(x.url)` with `x.url.startsWith('https://')`.
apps/server lint: src/research-report/index.ts:49:40: warning eslint(no-unused-vars): Parameter 'i' is declared but never used. Unused parameters should start with a '_'. help: Consider removing this parameter.
apps/server lint: src/research/index.ts:69:78: warning eslint(no-self-assign): this expression is assigned to itself help: Remove the self-assignment or assign to a different variable.
apps/server lint: Done

```

- Rust: `rustc 1.99.1 (58cf8f9c3 2026-10-13)`; Cargo: `cargo 1.99.1 (5f94df478 2026-08-27)`.
- GPUI Linux build deps installed with apt: `libvulkan1`, `mesa-vulkan-drivers`, `libwayland-dev`, `libxkbcommon-dev`, `libx11-dev`, `libfontconfig1-dev`, `xvfb`, `imagemagick`; measured apt exit 0.
- Root docs read for orientation: `README.md`, `AGENTS.md`, `docs/plan/PARITY.md` (read-only), P1-P4 exit reports, and `PARALLEL-EXIT.md`.
- Surprise: prior parallel-run files are present and treated as completed work; this run does not edit them.

## Open PRs

```text
#70 flotilla/phase2-14-devices-pairing — phase2-14: devices pairing (CAPY-228..236,240)
#69 flotilla/phase2-21-captain-machine-api — phase2-21: captain machine api (CAPY-094,492,493,555..561)
#68 flotilla/phase2-26-automations-core — phase2-26: automations core (CAPY-152,154,155,159..162,164..166,500)
#18 flotilla/17-captain-scheduler — 17-captain-scheduler: Captain scheduler: wakes, coalescing, heartbeat backoff, digest
#17 flotilla/16-captain-tools — 16-captain-tools: Captain tools: MCP endpoint, scoped run tokens, crew limits, Captain API
#16 flotilla/13-web-ui-actions — 13-web-ui-actions: Web UI actions: Needs-you, approvals, new thread, projects, message modes
#15 flotilla/14-github-autofix — 14-github-autofix: GitHub PR + CI wake + autofix loop guard
#14 flotilla/15-previews — 15-previews: Preview proxy on a separate origin (private by default)
#13 flotilla/12-web-ui-core — 12-web-ui-core: Web UI core: login, thread list, live thread view, cost meter
#12 flotilla/11-thread-runner — 11-thread-runner: Thread runner loop (container + adapter + kernel + events)
#11 flotilla/10-egress-gate — 10-egress-gate: Egress gate: per-thread allowlist proxy and internal tools relay
#10 flotilla/09-git-mirror — 09-git-mirror: mirror seeding and guarded pushes
#9 flotilla/08-auth-projects-api — 08-auth-projects-api: Auth (first-run admin, sessions), projects, read APIs
#8 flotilla/07-codex-adapter — 07-codex-adapter: codex adapter (official CLI, fixture-tested)
#7 flotilla/06-claude-code-adapter — 06-claude-code-adapter: claude-code adapter (official CLI, fixture-tested)
#6 flotilla/05-docker-driver — 05-docker-driver: Docker machine driver: hardened container, per-thread network, exec shim, reaper
#5 flotilla/04-adapter-host — 04-adapter-host: Adapter host, LocalTransport, fake + generic-cli adapters
#4 flotilla/03-kernel-budget — 03-kernel-budget: Kernel: budget meter, reservations, caps, secret scrubber, branch guard
#3 flotilla/02-event-store — 02-event-store: Event store + P1 schema + SSE
```

No open PR with `unblock` in its branch name was measured.

## Remote `flotilla/unblock-*` branches

```text
050bb373cd8cb168456f0fefe7648b8d34817b07	flotilla/unblock-01-readme-quickstart
4b5dc17c18ceaf2bef1c21e62f4e9448305d0ec5	flotilla/unblock-02-web-composer-queue
bb8f708ae46262197c5a9d5a2667e7276973e6d0	flotilla/unblock-03-web-composer-cards
3edf83d7b662ae91e9e06936682aec043bcf4a08	flotilla/unblock-04-web-settings-models
9e315a827c53a058786fb4af04e11dcbef6b3892	flotilla/unblock-05-web-captain-automations
de43495a459abca46c0b7a40effe519cd8005a9a	flotilla/unblock-06-issues-web-list
ce1bdc8e992b98a539814a04c4eaf2b5ef5c8f62	flotilla/unblock-07-issues-web-board
7f128648f717eb5495eb05e322305290fc882e51	flotilla/unblock-08-pr-page-wiring
0cabb288edf362c594d6f1ec406d0b18bbd64cc2	flotilla/unblock-09-pr-review-mentions
d0f52568cd528f011d347f3275dc980795a50610	flotilla/unblock-10-agent-tools
f7deccca67b6f274d1f97ad18438d7d9162e972e	flotilla/unblock-11-captain-lifecycle
7f5d4c9ed9e53f03a2953326f51550741702143d	flotilla/unblock-12-background-model
a21e3e86fecd44bf6ae2d01ffe984a9126c2b766	flotilla/unblock-13-machine-jobs
c2954fb61daecf14be89df55c63431005c9a575f	flotilla/unblock-14-review-machine
9b50c8d232b77d04b362df942de444c4e6c6b0e9	flotilla/unblock-15-env-pool-machine
937a9897bae45367d08452f5568835f003e7af71	flotilla/unblock-16-forks-side-chat
```

## Initial constraints

Native-owned files only: `apps/desktop/**`, `docs/native/**`, `docs/runlog/native-*.md`, and native plan/progress/decision files. Server, web, packages, migrations, deploy, root manifests, compose, README, CAPY ledgers, and unblock files are out of scope.
