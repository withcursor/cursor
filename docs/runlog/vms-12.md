# vms-12 eval/exit runlog

Implemented measured: `make eval-vms` harness covering E1-E7 fixture seams, machine JSON and Markdown scorecards, per-eval wall timings and p50/p95. `node scripts/eval-vms.mjs` exited 0 with `{"passed":5,"unverified":2,"failed":0,"total":7,"p50Ms":575,"p95Ms":1257}` in this VM.

Wrote `VMS-EXIT.md` with honest row status, live-check commands, unproven real-backend coverage and safety audit. No Tailscale login or real VM boot was attempted.
