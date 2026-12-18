#!/usr/bin/env bash
# Build the open-source pack template and copy it into the pack plugin.
# The template is the player channel of the open experimental edition:
# android-player-oss-x-sideload. It needs no private assembly checkout.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
ANDROID="$ROOT/apps/mobile-shell/android"
DEST="$ROOT/plugins/pack-apk/android/src/main/assets/player-template.apk"
GRADLE_ARGS=("$@")

export ASSETS_KIND=player
export VITE_CHANNEL_ID=android-player-oss-x-sideload
has_channel_build=0
if [ "$#" -gt 0 ]; then
  for arg in "$@"; do
    case "$arg" in
      -Ppocket.channelBuild=*) has_channel_build=1 ;;
    esac
  done
fi
if [ "$has_channel_build" -eq 0 ]; then
  GRADLE_ARGS+=("-Ppocket.channelBuild=generated/channel-build-oss-x.json")
fi
if [ -n "${JAVA_HOME:-}" ] && [ -x "$JAVA_HOME/bin/java" ]; then
  java_bin="$JAVA_HOME/bin/java"
else
  java_bin=java
fi
java_major="$("$java_bin" -version 2>&1 | sed -n 's/.*version "\([0-9][0-9]*\).*/\1/p' | head -1)"
if [ -n "$java_major" ] && [ "$java_major" -ge 25 ]; then
  echo "JDK $java_major: skipping AGP lintVital (JavaVersion.parse cannot read this JBR)"
  GRADLE_ARGS+=(
    -x lintVitalAnalyzeRelease
    -x lintVitalReportRelease
    -x lintVitalRelease
  )
fi
bash "$ROOT/scripts/sync-mobile-shell-assets.sh"
(
  cd "$ANDROID"
  gradle :player-template:assembleRelease --stacktrace "${GRADLE_ARGS[@]}"
)
SRC="$ANDROID/player-template/build/outputs/apk/release/player-template-release.apk"
if [ ! -f "$SRC" ]; then
  echo "player template APK missing: $SRC" >&2
  exit 1
fi
mkdir -p "$(dirname "$DEST")"
cp "$SRC" "$DEST"
rm -f "$ANDROID/player-templates/player-template-cloud.apk"
echo "Staged pack template → $DEST"
