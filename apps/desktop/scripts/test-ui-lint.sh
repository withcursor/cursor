#!/bin/sh
set -eu
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
mkdir -p "$tmp/x"
printf 'use gpui::rgb; fn bad() { rgb(0x123456); }\n' > "$tmp/x/bad.rs"
if UI_LINT_ROOT="$tmp" sh scripts/ui-lint.sh >/dev/null 2>&1; then
  echo "ui-lint accepted planted violation" >&2
  exit 1
fi
