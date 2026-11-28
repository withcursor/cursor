# unblock-12 background model

ROWS: CAPY-163, CAPY-338.

- CAPY-163: automation `run_when` now has a production gate instead of the default-deny injection point. The gate resolves the automation's configured gate model through the model-policy catalog, resolves the automation's explicit gate model directly (not the owner's background title/summary override), requires the resolved connection to be a free connection, sends a strict yes/no prompt, and treats resolution/model failure or a non-free selection as `no` rather than using a paid connection. Automation trigger data sent to the model is limited to the fixed context allowlist and nonce-fenced as untrusted; raw webhook payloads and secret-bearing fields are not copied.
- CAPY-338: background text generation is centralized in `background-model`. Thread title regeneration passes the owner id into the existing background-model policy resolver; a configured background model generates the title, while missing/unusable configuration falls back to the offline heuristic. A session-protected `POST /api/v1/background-model/pr-summary` endpoint generates PR summaries through the same resolver and reports `offline: true` when no background model is usable. Thread messages and PR diffs are nonce-fenced before entering model prompts.
- One-shot adapter execution is deliberately limited to the local `fake` adapter: vendor CLI adapters are agentic and must not execute untrusted title/summary prompts on the server host. Non-fake background selections therefore fall back offline in this unit; live/vendor background behavior is unverified.

The default gate model is migrated/created as the catalog-backed `fake-small` free model.

Verification: focused integration tests use ephemeral local Postgres where needed, local fixtures, and the scripted `fake` adapter. `pnpm --filter @flotilla/server exec vitest run src/thread-lifecycle/thread-lifecycle.test.ts src/background-model/background-model.test.ts src/automations-core/automations-core.test.ts` passes (3 files, 16 tests). The lifecycle test proves a thread with no configured background uses the offline heuristic, then uses the configured `fake-small` background selection through the real fake adapter (`Hello`), then falls back after the policy is removed. The PR-summary route test uses the real fake adapter. `pnpm -r typecheck` passes. Final `make check` output is pasted in the PR body.

Shared integration seams: `automations-core` now supplies the production gate and owner id to gate resolution; `thread-lifecycle` now invokes the model-backed title generator; `api-platform` idempotency reads each POST once under a bounded 4 MiB cap and reconstructs the downstream request body. These are the minimal production wiring points for the two rows.

Unverified: real vendor/free-hosted model behavior, vendor CLI one-shot safety, browser presentation of background failures, and paid-account/ZDR behavior. No paid APIs, vendor logins, or external model calls were used.
