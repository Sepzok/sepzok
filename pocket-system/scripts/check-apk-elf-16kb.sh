#!/usr/bin/env bash
# Unpack an APK/AAB and fail if any *64-bit* bundled .so is not 16 KB aligned.
# armeabi-v7a / x86 stay on 4 KB pages; Google’s 16 KB page-size gate is for
# arm64-v8a and x86_64 (CN store fat APKs still ship 32-bit vendor .so).
set -euo pipefail

if [ "$#" -lt 1 ]; then
  echo "usage: $0 <app.apk|app.aab>" >&2
  exit 2
fi

archive=$1
if [ ! -f "$archive" ]; then
  echo "missing $archive" >&2
  exit 2
fi

here=$(cd "$(dirname "$0")" && pwd)
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT

unzip -qq -o "$archive" -d "$tmp" 'lib/*/*.so' '*/lib/*/*.so' 2>/dev/null || true

sos=()
while IFS= read -r f; do
  [ -n "$f" ] && sos+=("$f")
done < <(
  find "$tmp" -name '*.so' -type f \
    \( -path '*/lib/arm64-v8a/*' -o -path '*/lib/x86_64/*' \) | sort
)

if [ "${#sos[@]}" -eq 0 ]; then
  echo "ok: 0 64-bit libraries in $archive"
  exit 0
fi

bash "$here/check-elf-16kb-align.sh" "${sos[@]}"
