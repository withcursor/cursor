# native-09 runlog: captain view

Measured implementation: W2 captain workspace now has a real right-pane Overview with needs-you rows, in-progress and pull-request groups, crew rows, digest lines, and read-only notes copy. Fixture digest and crew data come from `flotilla-fake`-compatible typed state; no server files changed.

```text
$ identify -format '%wx%h mean=%[mean]' docs/native/qa/native-09.png
1280x800 mean=5064.64

$ make -C apps/desktop check
advisories ok, bans ok, licenses ok, sources ok
scripts/ui-lint.sh
scripts/check-bans.sh
scripts/test-ui-lint.sh
exit=0
```

Root `make check`: exit 0 on the same TypeScript tree in the native-08 merge batch (warnings only). Pull-request counts are 0 because no typed PR endpoint exists in the protocol facade (`inferred`; no fabricated count).
