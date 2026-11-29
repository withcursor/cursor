# unblock-20: org models

Measured with ephemeral Postgres, real migrations, the fake adapter and local fixtures. No live vendor credentials, paid APIs or real Azure calls.

- CAPY-323 done: org-scoped Azure OpenAI connection fixture stores endpoint/deployment/sealed vault key, lists models for org members, and `connectionEnv` passes `AZURE_OPENAI_BASE_URL`, `AZURE_OPENAI_DEPLOYMENT` and `AZURE_OPENAI_API_KEY` to the next run.
- CAPY-324 done: fake provider refuses `priority`; request retries once as `standard` and reports `fellBack`.
- CAPY-326 done: `fast/pro/ultrafast/daybreak` map to model, tier and effort; an unknown mode returns validation failure.
- CAPY-334 done: org settings fixture enforces members-connect-own, members-choose-runout, only-connection, off-model and validates Compact-at range.
- CAPY-482 done: a non-owner who can view a shared Captain can approve credits; answering the Captain budget approval covers matching pending crew approvals.

Focused outputs: server org-models tests 4/4 passed; web org-models test 1/1 passed; `pnpm -r typecheck` passed; `make check` passed. Regression: `src/subagent-core/subagent-core.test.ts` 12/12 passed after increasing random thread-code entropy.

Unverified: real Azure behavior and real provider priority-tier responses.
