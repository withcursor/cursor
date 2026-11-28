#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
out=${1:-dist}
rm -rf "$out"
mkdir -p "$out/flotilla"
if [ "${FLOTILLA_PACKAGE_DEBUG:-0}" = 1 ]; then
  cargo build -p flotilla-desktop >/dev/null
  cp target/debug/flotilla-desktop "$out/flotilla/flotilla"
else
  cargo build --release -p flotilla-desktop >/dev/null
  cp target/release/flotilla-desktop "$out/flotilla/flotilla"
fi
cat > "$out/flotilla/flotilla.desktop" <<'EOF'
[Desktop Entry]
Type=Application
Name=Flotilla
Exec=flotilla
Icon=flotilla
Terminal=false
Categories=Development;
EOF
printf 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==' | base64 -d > "$out/flotilla/flotilla.png" 2>/dev/null || true
tar -C "$out" -czf "$out/flotilla-linux-x86_64.tar.gz" flotilla
(cd "$out" && sha256sum flotilla-linux-x86_64.tar.gz > SHA256SUMS)
echo "$out/flotilla-linux-x86_64.tar.gz"
