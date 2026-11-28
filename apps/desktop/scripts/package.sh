#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
out=${1:-dist}
if [ -e "$out" ] && [ -n "$(ls -A "$out" 2>/dev/null)" ]; then
  echo "output directory is not empty: $out" >&2
  exit 1
fi
mkdir -p "$out/flotilla"
if [ "${FLOTILLA_PACKAGE_DEBUG:-0}" = 1 ]; then
  cargo build -p flotilla-desktop >/dev/null
  cp target/debug/flotilla-desktop "$out/flotilla/flotilla-bin"
else
  cargo build --release -p flotilla-desktop >/dev/null
  cp target/release/flotilla-desktop "$out/flotilla/flotilla-bin"
fi
cat > "$out/flotilla/flotilla" <<'EOF'
#!/bin/sh
here=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
exec "$here/flotilla-bin" "$@"
EOF
chmod +x "$out/flotilla/flotilla"
cat > "$out/flotilla/install-desktop.sh" <<'EOF'
#!/bin/sh
set -eu
here=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
applications=${XDG_DATA_HOME:-$HOME/.local/share}/applications
mkdir -p "$applications"
cat > "$applications/flotilla.desktop" <<DESKTOP
[Desktop Entry]
Type=Application
Name=Flotilla
Exec=\"$here/flotilla\"
Icon=$here/flotilla.png
Terminal=false
Categories=Development;
DESKTOP
echo "$applications/flotilla.desktop"
EOF
chmod +x "$out/flotilla/install-desktop.sh"
cat > "$out/flotilla/flotilla.desktop" <<'EOF'
[Desktop Entry]
Type=Application
Name=Flotilla
Exec=./flotilla
Icon=flotilla
Terminal=false
Categories=Development;
EOF
printf 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==' | base64 -d > "$out/flotilla/flotilla.png" 2>/dev/null || true
tar -C "$out" -czf "$out/flotilla-linux-x86_64.tar.gz" flotilla
(cd "$out" && sha256sum flotilla-linux-x86_64.tar.gz > SHA256SUMS)
echo "$out/flotilla-linux-x86_64.tar.gz"
