#!/usr/bin/env bash
# Fail if any listed ELF .so has a LOAD segment alignment below 16 KB.
set -euo pipefail

if [ "$#" -lt 1 ]; then
  echo "usage: $0 <lib.so> [lib.so ...]" >&2
  exit 2
fi

find_readelf() {
  if command -v readelf >/dev/null 2>&1; then
    command -v readelf
    return 0
  fi
  if command -v llvm-readelf >/dev/null 2>&1; then
    command -v llvm-readelf
    return 0
  fi
  local sdk="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-$HOME/Library/Android/sdk}}"
  local cand
  for cand in "$sdk"/ndk/*/toolchains/llvm/prebuilt/*/bin/llvm-readelf; do
    if [ -x "$cand" ]; then
      printf '%s\n' "$cand"
      return 0
    fi
  done
  echo "readelf not found (need readelf, llvm-readelf, or Android NDK llvm-readelf)" >&2
  exit 2
}

READELF="$(find_readelf)"
need=16384
failed=0
for f in "$@"; do
  if [ ! -f "$f" ]; then
    echo "missing $f" >&2
    failed=1
    continue
  fi
  while read -r align; do
    [ -z "$align" ] && continue
    dec=""
    case "$align" in
      0x*|0X*) dec=$((align)) ;;
      *[!0-9]*)
        echo "FAIL $f LOAD align=$align (not a number)" >&2
        failed=1
        continue
        ;;
      *) dec="$align" ;;
    esac
    if [ "$dec" -lt "$need" ]; then
      echo "FAIL $f LOAD align=$dec (need >= $need)" >&2
      failed=1
    fi
  done < <("$READELF" -lW "$f" | awk '/LOAD/ { print $NF }')
done

if [ "$failed" -ne 0 ]; then
  exit 1
fi
echo "ok: $# libraries 16 KB aligned"
