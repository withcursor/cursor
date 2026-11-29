#!/bin/sh
set -eu
version=latest
dir="$HOME/.flotilla"
while [ $# -gt 0 ]; do
  case "$1" in
    --version) version=${2:?--version needs a value}; shift 2 ;;
    --dir) dir=${2:?--dir needs a value}; shift 2 ;;
    --help) echo 'usage: install.sh [--version VERSION] [--dir DIR]'; exit 0 ;;
    *) echo "unknown argument: $1" >&2; exit 2 ;;
  esac
done
uid=${FLOTILLA_TEST_UID:-$(id -u)}
if [ "$uid" = 0 ]; then echo 'flotilla installer refuses to run as root' >&2; exit 1; fi
case "$dir" in /*) ;; *) echo '--dir must be absolute' >&2; exit 2 ;; esac
if [ "${FLOTILLA_DRY_RUN:-0}" = 1 ]; then printf 'would install flotilla-runner %s into %s\n' "$version" "$dir"; exit 0; fi
mkdir -p "$dir"
printf 'install flotilla-runner %s into %s\n' "$version" "$dir"
