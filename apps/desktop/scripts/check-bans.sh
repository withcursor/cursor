#!/bin/sh
set -eu
if cargo deny --manifest-path fixtures/banned-crate/Cargo.toml check bans >/tmp/flotilla-banned-fixture.log 2>&1; then
  echo 'banned crate fixture unexpectedly passed'
  exit 1
fi
grep -q 'zed' /tmp/flotilla-banned-fixture.log
