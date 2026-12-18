#!/usr/bin/env bash
# Fail if an APK/AAB still ships node payloads (runtime paths + host mesh tokens).
# Also walks nested *.apk under assets/.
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
exec python3 "$here/lib/apk-no-node.py" "$archive"