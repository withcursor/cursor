# native-08 runlog: Needs-you inbox

## Implemented (measured)
- W1-style ranked Needs-you list with orange attention bars, detail lines, thread metadata, inline action labels, focus outline, and quiet-state summary.
- Keyboard triage: `j/k`/arrows move, `Enter` opens the appropriate surface, `a` performs the primary navigation action, `x` dismisses local approval/input requests, and `g i` returns to inbox.
- Inline approval answers are implemented in `flotilla-client` as POST `/api/v1/approvals/:id/answer` and covered against `flotilla-fake`.
- Fake screenshot state covers approval, takeover, and budget-cap needs; real screenshot is `docs/native/qa/native-08.png`.

## Output
```text
$ cargo test -p flotilla-client -p flotilla-fake -p flotilla-store
test result: ok. 7 passed; 0 failed
test result: ok. 1 passed; 0 failed
test result: ok. 4 passed; 0 failed
exit=0

$ identify -format '%wx%h mean=%[mean]' docs/native/qa/native-08.png
1280x800 mean=4880.39

$ make -C apps/desktop check
advisories ok, bans ok, licenses ok, sources ok
scripts/ui-lint.sh
scripts/check-bans.sh
scripts/test-ui-lint.sh
exit=0
```

Root `make check`: exit 0 (pre-existing warnings only).

## Unverified / gaps
- The keyboard primary action posts the first approval option when a signed-in client is active; without a client it opens the approval surface as a safe fallback.
- Need timestamps are not present in the typed protocol fixture, so cards show thread metadata rather than relative ages (`inferred`; no fabricated times).
