#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
out=${1:-dist}
if [ -e "$out" ] && [ -n "$(ls -A "$out" 2>/dev/null)" ]; then
  echo "output directory is not empty: $out" >&2
  exit 1
fi
mkdir -p "$out/cursor"
if [ "${FLOTILLA_PACKAGE_DEBUG:-0}" = 1 ]; then
  cargo build -p flotilla-desktop >/dev/null
  cp target/debug/flotilla-desktop "$out/cursor/cursor-bin"
else
  cargo build --release -p flotilla-desktop >/dev/null
  cp target/release/flotilla-desktop "$out/cursor/cursor-bin"
fi
cat > "$out/cursor/cursor" <<'EOF'
#!/bin/sh
here=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
exec "$here/cursor-bin" "$@"
EOF
chmod +x "$out/cursor/cursor"
cat > "$out/cursor/install-desktop.sh" <<'EOF'
#!/bin/sh
set -eu
here=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
data_home=${XDG_DATA_HOME:-$HOME/.local/share}
applications=$data_home/applications
icons=$data_home/icons/hicolor/512x512/apps
mkdir -p "$applications" "$icons"
cp "$here/cursor.png" "$icons/cursor.png"
cat > "$applications/cursor.desktop" <<DESKTOP
[Desktop Entry]
Type=Application
Name=Cursor
Exec="$here/cursor"
Icon=cursor
Terminal=false
Categories=Development;
StartupWMClass=cursor
DESKTOP
echo "$applications/cursor.desktop"
EOF
chmod +x "$out/cursor/install-desktop.sh"
cat > "$out/cursor/cursor.desktop" <<'EOF'
[Desktop Entry]
Type=Application
Name=Cursor
Exec=./cursor
Icon=cursor
Terminal=false
Categories=Development;
StartupWMClass=cursor
EOF
cp crates/flotilla-ui-kit/assets/brand/cursor-icon.png "$out/cursor/cursor.png"
cp crates/flotilla-ui-kit/assets/brand/cursor-icon.svg "$out/cursor/cursor.svg"
tar -C "$out" -czf "$out/cursor-linux-x86_64.tar.gz" cursor
(cd "$out" && sha256sum cursor-linux-x86_64.tar.gz > SHA256SUMS)
echo "$out/cursor-linux-x86_64.tar.gz"
