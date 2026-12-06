#!/usr/bin/env bash
set -u

log=${1:-/tmp/cursor-make-check.log}
if [ $# -gt 0 ]; then
  shift
fi
if [ $# -eq 0 ]; then
  set -- make check
fi

{
  "$@"
  rc=$?
  echo "exit=$rc"
  exit "$rc"
} >"$log" 2>&1
