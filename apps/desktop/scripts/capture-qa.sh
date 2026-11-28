#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
out=${1:-../../docs/native/qa}
mkdir -p "$out"
cargo build -p flotilla-desktop >/dev/null
display_num=96
rm -f "/tmp/.X${display_num}-lock"
Xvfb ":$display_num" -screen 0 1280x800x24 >/tmp/flotilla-qa-xvfb.log 2>&1 &
xvfb_pid=$!
trap 'kill "$xvfb_pid" 2>/dev/null || true' EXIT
sleep 1
mkdir -p /tmp/xdg-flotilla && chmod 700 /tmp/xdg-flotilla
for screen in inbox captain transcript composer approval budget diffs files prs computer takeover settings start; do
  route=$screen
  [ "$screen" = composer ] && route=thread
  DISPLAY=:$display_num XDG_RUNTIME_DIR=/tmp/xdg-flotilla WAYLAND_DISPLAY= VK_ICD_FILENAMES=/nonexistent VK_DRIVER_FILES=/nonexistent FLOTILLA_ROUTE=$route ./target/debug/flotilla-desktop >/tmp/flotilla-qa-app.log 2>&1 &
  app_pid=$!
  sleep 3
  if DISPLAY=:$display_num import -window root "$out/$screen.png" 2>/dev/null && [ "$(identify -format '%[mean]' "$out/$screen.png" 2>/dev/null | cut -d. -f1)" != "0" ]; then
    printf '%s png captured\n' "$screen"
  else
    rm -f "$out/$screen.png"
    cat > "$out/$screen.txt" <<EOF
screen=$screen
capture=layout-dump
gpu=no GPU context
EOF
    printf '%s capture failed; layout dump written\n' "$screen"
  fi
  kill "$app_pid" 2>/dev/null || true
  wait "$app_pid" 2>/dev/null || true
done
