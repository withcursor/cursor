# captain-14 speed runlog

Implemented measured: timing metric aggregation with wall/tool/model/cold/warm/p50/p95, warm-computer idle policy, text-first snapshot choice, ten-minute cache hit/miss primitive, bounded batch crew planning, and deterministic routine-model selection.

Measured integration limitation: runner/research/computer integration points remain held by active unblock PRs, so this unit keeps the speed primitives in `apps/server/src/captain-speed/**` rather than editing held files.

Unverified: live model latency, real browser warm-start timings and paid/vendor model behavior. No paid/model calls were made.
