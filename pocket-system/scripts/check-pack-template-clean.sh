#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
APK="${1:-}"
if [ -z "$APK" ]; then
  echo "usage: check-pack-template-clean.sh <template.apk>" >&2
  exit 2
fi
node "$ROOT/scripts/check-pack-template-clean.mjs" "$APK"
