# Native handoff waves

Parent coordination rules: children do not edit `PARITY-NATIVE.md` or `PROGRESS-NATIVE.md`; they write `docs/runlog/native-NN.md` and append-only decisions/notices. All PRs target `flotilla/p1`, never `main`.

| Wave | Units |
|---|---|
| setup | plan-native, plan-native-handoffs |
| 1 | native-01, then 02 and 05, then 03 and 04, then 06 |
| 2 | 07, 08, 09, 10 |
| 3 | 11, 13, 14, 15, then 12, 16, 17 |
| 4 | 18, 19, 20, then 21, then 22 |

Every `native-NN` handoff owns exactly row `NATIVE-0NN`; run `python3 docs/plan/scripts/native_ledger_check.py` after edits.
