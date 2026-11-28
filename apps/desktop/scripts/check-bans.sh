#!/bin/sh
set -eu
log=$(mktemp)
trap 'rm -f "$log"' EXIT
if cargo deny --manifest-path fixtures/banned-crate/Cargo.toml check bans >"$log" 2>&1; then
  echo 'banned crate fixture unexpectedly passed'
  exit 1
fi
grep -q 'zed' "$log"
