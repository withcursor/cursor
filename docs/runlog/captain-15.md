# captain-15 eval harness runlog

Implemented measured: `make eval-captain` harness with E1-E6 focused fixture/test mapping, per-eval wall timings, p50/p95 summary, machine JSON and Markdown scorecard output. It uses local unit fixtures and the scripted fake seams; no paid APIs, Ollama, vendor logins, or real browsers are required.

Measured in this VM after captain-14 merged: `node scripts/eval-captain.mjs` exited 0 with `{"passed":6,"total":6,"p50Ms":567,"p95Ms":615}`. The harness proves local seam suites; it does not yet claim full scenario-level E4/E5/E6 integration, which is blocked on runner/computer integration seams.

Unverified: full Docker/browser E2 persistence and live vendor behavior. Exact local command: `make eval-captain`.
