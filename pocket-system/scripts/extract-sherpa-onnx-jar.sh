#!/usr/bin/env bash
# Fetch pinned sherpa-onnx AAR and extract Java API jar for Gradle (no native .so in APK).
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
# shellcheck source=scripts/lib/speech-engine-field.sh
source "$ROOT/scripts/lib/speech-engine-field.sh"
LIBS="$ROOT/apps/mobile-shell/android/app/libs"
VERSION="$(speech_engine_field version "$ROOT")"
JAR_NAME="sherpa-onnx-${VERSION}.jar"
DEST="$LIBS/$JAR_NAME"

bash "$ROOT/scripts/fetch-sherpa-onnx-android.sh"

AAR="$LIBS/sherpa-onnx-${VERSION}.aar"
if [ ! -f "$AAR" ]; then
  echo "Missing AAR after fetch: $AAR" >&2
  exit 1
fi

TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
unzip -q -j "$AAR" classes.jar -d "$TMP"
mv "$TMP/classes.jar" "$DEST"
echo "Extracted $DEST ($(ls -lh "$DEST" | awk '{print $5}'))"
