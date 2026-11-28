# native-10 runlog: transcript foundation

Measured implementation: transcript renders typed event rows when events exist, falls back to thread rows otherwise, groups worked-for/tool activity copy, includes status/evidence text, keeps the floating composer, and has a pure 10k-event virtualization window test. Rendering remains capped to the visible fixture window rather than materializing all events.

```text
$ cargo test -p flotilla-screens -p flotilla-desktop
test result: ok. 14 passed; 0 failed
exit=0

$ identify -format '%wx%h mean=%[mean]' docs/native/qa/native-10.png
1280x800 mean=5101.56

$ make -C apps/desktop check
advisories ok, bans ok, licenses ok, sources ok
scripts/ui-lint.sh
scripts/check-bans.sh
scripts/test-ui-lint.sh
exit=0
```

Unverified: live SSE incremental transcript rendering is not yet wired into the shell (`unverified live-stream`; fake fixtures only by rule). The 10k check is a virtualization logic test on this VM, not a GPUI frame-time benchmark.
