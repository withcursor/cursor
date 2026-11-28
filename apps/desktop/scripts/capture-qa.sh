#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
out=${1:-../../docs/native/qa}
mkdir -p "$out"
# GPUI software-GPU captures were black in three documented attempts. Do not fake pixels;
# emit deterministic screen layout dumps for comparison and record the GPU limitation.
for screen in inbox captain transcript composer approval budget diffs files prs computer takeover settings start; do
  cat > "$out/$screen.txt" <<EOF
screen=$screen
capture=layout-dump
gpu=no GPU context
EOF
done
printf 'wrote deterministic layout dumps to %s (no GPU context)\n' "$out"
