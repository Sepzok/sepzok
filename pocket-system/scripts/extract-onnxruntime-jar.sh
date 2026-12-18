#!/usr/bin/env bash
# Fetch pinned onnxruntime-android AAR and extract Java API jar for Gradle (no native .so in APK).
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
LIBS="$ROOT/apps/mobile-shell/android/app/libs"
VERSION="${POCKET_ONNXRUNTIME_VERSION:-1.20.0}"
JAR_NAME="onnxruntime-android-${VERSION}.jar"
DEST="$LIBS/$JAR_NAME"
AAR="$LIBS/onnxruntime-android-${VERSION}.aar"
URL="https://repo1.maven.org/maven2/com/microsoft/onnxruntime/onnxruntime-android/${VERSION}/onnxruntime-android-${VERSION}.aar"
EXPECTED_SHA256="07a8f71ef890afed8c6087a56220e6d558a492804276ee2dd7cb7f6262242027"

mkdir -p "$LIBS"

need_fetch=1
if [ -f "$AAR" ]; then
  have="$(shasum -a 256 "$AAR" | awk '{print $1}')"
  if [ "$have" = "$EXPECTED_SHA256" ]; then
    need_fetch=0
  else
    echo "Stale AAR sha256 $have, refetching" >&2
    rm -f "$AAR"
  fi
fi
if [ "$need_fetch" -eq 1 ]; then
  echo "Fetching $URL"
  curl -fsSL -o "$AAR" "$URL"
fi

have="$(shasum -a 256 "$AAR" | awk '{print $1}')"
if [ "$have" != "$EXPECTED_SHA256" ]; then
  echo "onnxruntime AAR sha256 mismatch: $have" >&2
  exit 1
fi

TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
unzip -q -j "$AAR" classes.jar -d "$TMP"
mv "$TMP/classes.jar" "$DEST"
echo "Extracted $DEST ($(ls -lh "$DEST" | awk '{print $5}'))"
echo "AAR sha256 $have bytes $(wc -c < "$AAR" | tr -d ' ')"
