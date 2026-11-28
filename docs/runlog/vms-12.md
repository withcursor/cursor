# vms-12 eval/exit runlog

Implemented measured: `make eval-vms` harness covering E1-E7 fixture seams, machine JSON and Markdown scorecards, per-eval wall timings and p50/p95. `node scripts/eval-vms.mjs` exited 0 with `{"passed":7,"total":7,"p50Ms":595,"p95Ms":667}` in this VM.

Wrote `VMS-EXIT.md` with honest row status, live-check commands, unproven real-backend coverage and safety audit. No Tailscale login or real VM boot was attempted.
