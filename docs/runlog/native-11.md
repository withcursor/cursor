# native-11 composer runlog

Measured on this VM, software GPU.

## Commands

```text
$ make -C apps/desktop check
advisories ok, bans ok, licenses ok, sources ok
scripts/ui-lint.sh
scripts/check-bans.sh
scripts/test-ui-lint.sh
exit 0
```

```text
$ cargo test -p flotilla-screens
test result: ok. 14 passed; 0 failed
```

```text
$ identify -format '%wx%h mean=%[mean]' docs/native/qa/native-11.png
1280x800 mean=3804.46
```

## Implemented

- multiline composer input with Shift+Enter newline, Backspace editing and Ctrl/Cmd+V paste
- `@file` extraction and visible file count
- slash-command parsing, including `/plan` reflected in the Plan toggle
- model/effort chip cycling, access-level chip cycling, Plan toggle
- queue/steer selection for existing threads and thread creation from the start screen
- image paste detection with a visible image attachment marker

## Limits

Image paste is detected locally, but no upload endpoint is implemented in the native client; recorded in `docs/native/NATIVE-GAPS.md`. Real server execution remains fake-only per the run rules.
