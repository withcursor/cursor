#!/bin/sh
set -eu
check_bad() {
  tmp=$(mktemp -d)
  mkdir -p "$tmp/x"
  printf '%s
' "$1" > "$tmp/x/bad.rs"
  if UI_LINT_ROOT="$tmp" sh scripts/ui-lint.sh >/dev/null 2>&1; then
    echo "ui-lint accepted planted violation: $1" >&2
    rm -rf "$tmp"
    exit 1
  fi
  rm -rf "$tmp"
}
check_bad 'use gpui::rgb; fn bad() { rgb(0x123456); }'
check_bad 'use gpui::rgb; fn bad() { rgb(0x123456_u32); }'
check_bad 'use gpui::rgba; fn bad() { rgba(0x12345678); }'
check_bad 'use gpui::rgb; fn bad() { rgb(0x12_34_56); }'
check_bad 'use flotilla_ui_kit::tokens::{NEEDS}; use gpui::rgb; fn bad() { rgb(NEEDS); }'
