#!/bin/sh
set -eu

fail() { echo "not ok - $1" >&2; exit 1; }
assert_file_missing_content() {
  if grep -q "$2" "$1"; then fail "$3"; fi
}

tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
repo="$tmp/repo"
fakebin="$tmp/bin"
home="$tmp/home"
mkdir -p "$repo" "$fakebin" "$home"
cp flotilla cursor flotilla-images.env "$repo/"

cat > "$fakebin/docker" <<'FAKE'
#!/bin/sh
printf '%s\n' "$*" >> "$FAKE_DOCKER_LOG"
cmd=''
for arg in "$@"; do
  case $arg in version|info|pull|up|logs|ps|exec) [ -n "$cmd" ] || cmd=$arg ;;
  esac
done
case $cmd in
  version) echo 'Docker Compose version v2.32.4' ;;
  info) [ "${FAKE_DAEMON_UP:-1}" = 1 ] || exit 1 ;;
  pull|up) exit 0 ;;
  logs) echo 'first-run setup token: should-be-redacted' ;;
  ps) echo 'fake server running' ;;
  exec) echo 'fake-setup-token' ;;
  *) exit 1 ;;
esac
exit 0
FAKE
cat > "$fakebin/curl" <<'FAKE'
#!/bin/sh
[ "${FAKE_HEALTHY:-1}" = 1 ] || exit 1
printf 'ok\n'
FAKE
cat > "$fakebin/xdg-open" <<'FAKE'
#!/bin/sh
printf '%s\n' "$1" >> "$XDG_OPEN_LOG"
FAKE
chmod +x "$fakebin/docker" "$fakebin/curl" "$fakebin/xdg-open"

# Missing Docker fails before requiring any external path tools.
(
  cd "$repo"
  if PATH=/nonexistent /bin/sh ./cursor up >"$tmp/missing.out" 2>&1; then exit 1; fi
)
grep -q 'Docker is not installed. Fix:' "$tmp/missing.out" || fail 'missing Docker fix line'
echo 'ok - missing Docker prints one fix line'

# A down daemon is a separate plain diagnosis.
export FAKE_DOCKER_LOG="$tmp/docker.log" XDG_OPEN_LOG="$tmp/opened.log"
if (cd "$repo" && PATH="$fakebin:$PATH" FAKE_DAEMON_UP=0 HOME="$home" XDG_CONFIG_HOME="$home/.config" ./cursor up >"$tmp/daemon.out" 2>&1); then
  fail 'daemon-down run unexpectedly succeeded'
fi
grep -q 'The Docker daemon is not running. Fix:' "$tmp/daemon.out" || fail 'daemon fix line'
echo 'ok - stopped daemon prints one fix line'

# A pre-existing token is reused, stdout stays one line, and the token is never printed.
token=0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef
key=FLOTILLA_LOCAL_TOKEN
printf '%s=%s\n' "$key" "$token" > "$repo/.env"
chmod 600 "$repo/.env"
(cd "$repo" && PATH="$fakebin:$PATH" HOME="$home" XDG_CONFIG_HOME="$home/.config" ./cursor up >"$tmp/up.out")
expected='Cursor is ready: http://localhost:8080 (opened in your browser)'
[ "$(cat "$tmp/up.out")" = "$expected" ] || fail 'one-line ready output differed'
[ "$(wc -l < "$tmp/up.out")" -eq 1 ] || fail 'ready output was not one line'
grep -q "$token" "$tmp/up.out" && fail 'token appeared on stdout'
[ "$(cat "$repo/.env")" = "$key=$token" ] || fail '.env token was not reused'
grep -q "token=$token" "$tmp/opened.log" || fail 'browser did not receive enter link'
grep -q '"token":"'"$token"'"' "$home/.config/flotilla/local.json" || fail 'local.json missing token'
[ "$(stat -c %a "$home/.config/flotilla/local.json")" = 600 ] || fail 'local.json is not mode 600'
echo 'ok - token reused, browser opened, stdout is one safe line'

(cd "$repo" && PATH="$fakebin:$PATH" HOME="$home" XDG_CONFIG_HOME="$home/.config" ./cursor up >"$tmp/up2.out")
[ "$(cat "$tmp/up2.out")" = "$expected" ] || fail 'second run output changed'
[ "$(cat "$repo/.env")" = "$key=$token" ] || fail 'second run changed .env'
echo 'ok - second run is safe and stable'

# The legacy launcher remains a thin working alias.
(cd "$repo" && PATH="$fakebin:$PATH" HOME="$home" XDG_CONFIG_HOME="$home/.config" ./flotilla up --no-open >"$tmp/alias.out")
grep -q '^Cursor is ready: http://localhost:8080$' "$tmp/alias.out" || fail 'legacy flotilla alias did not reach cursor'
echo 'ok - legacy flotilla alias works'


# Public mode prints the setup link through the server command and never a local enter link.
(cd "$repo" && PATH="$fakebin:$PATH" HOME="$home" XDG_CONFIG_HOME="$home/.config" ./cursor up --public --no-open >"$tmp/public.out")
grep -q '^Cursor setup: http://.*/#/setup?token=fake-setup-token$' "$tmp/public.out" || fail 'public setup link missing'
! grep -q "$token" "$tmp/public.out" || fail 'public output leaked local token'
echo 'ok - public mode prints setup link without local token'

# Startup failure prints redacted server lines and a plain fix.
if (cd "$repo" && PATH="$fakebin:$PATH" FAKE_HEALTHY=0 FLOTILLA_HEALTH_TIMEOUT=2 HOME="$home" XDG_CONFIG_HOME="$home/.config" ./cursor up --no-open >"$tmp/unhealthy.out" 2>&1); then
  fail 'unhealthy run unexpectedly succeeded'
fi
grep -q 'Cursor did not become ready. Fix:' "$tmp/unhealthy.out" || fail 'unhealthy fix line missing'
grep -q 'first-run setup token: <redacted>' "$tmp/unhealthy.out" || fail 'server lines were not redacted'
echo 'ok - unhealthy start prints redacted logs and fix'

assert_file_missing_content "$tmp/missing.out" 'first-run setup token' 'missing-docker output leaked setup material'
echo 'ok - no token material in failure output'
