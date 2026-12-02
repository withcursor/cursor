# native-12/13/14/15 workflow runlog

Measured on this VM, software GPU.

```text
$ make -C apps/desktop check
advisories ok, bans ok, licenses ok, sources ok
scripts/ui-lint.sh
scripts/check-bans.sh
scripts/test-ui-lint.sh
exit 0
```

```text
native-approval.png 1280x800 mean=4016.69
native-budget.png 1280x800 mean=3986.1
native-computer.png 1280x800 mean=4905.71
```

Implemented: clickable and keyboard-number approval options with sensitive always-rules suppressed; budget cap blocks composer submission and open raise/stop decisions are actionable; context pane exposes Diffs/Files/PRs navigation; computer takeover toggles Take over/I'm done and renders credential-needed warning without exposing secrets. Existing fake-WebSocket, input mapping and sentinel tests remain the native-15 coverage.

Additional native-16/17 verification: `make -C apps/desktop check` exit 0; `native-palette.png` 1280x800 mean=3975.82. Implemented dynamic window title counts, throttled system notification requests for newly appearing needs-you items, a clickable command palette, and settings shortcut reference. Type-to-search filtering is covered by pure `palette_match` tests but is not yet wired into the palette text input.
