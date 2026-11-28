# native-06 shell runlog

measured:
```text
make -C apps/desktop check
exit 0
cargo test -p flotilla-screens
10 passed; 0 failed
cargo test -p flotilla-computer
2 passed; 0 failed
```

Implemented shell routes, sidebar, keyboard focus reducer, empty states, needs inbox, captain overview, transcript shell, composer, approval card, budget usage, diff pane, computer frame/takeover copy, settings/command-palette logic, fake-data run, computer input mapping, notification throttling, session-file fallback, accessibility control names, and indexed 10k-event ranges.

Xvfb visual capture remains `unverified (no GPU context)` after the documented native-01/native-05 black-capture attempts; no screenshot is fabricated.
