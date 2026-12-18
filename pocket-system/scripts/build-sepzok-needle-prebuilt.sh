#!/usr/bin/env bash
# Compile libsepzok_needle.so once (NDK arm64) into jniLibs.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
ABI="arm64-v8a"
NDK_VER="27.2.12479018"
CMAKE_VER="3.22.1"
SDK="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-$HOME/Library/Android/sdk}}"
NDK="$SDK/ndk/$NDK_VER"
CMAKE_BIN="$SDK/cmake/$CMAKE_VER/bin/cmake"
NINJA="$SDK/cmake/$CMAKE_VER/bin/ninja"
VENDOR="$ROOT/vendor/needle-android"
OUT="$ROOT/apps/mobile-shell/android/app/src/main/jniLibs/$ABI"
BUILD="$ROOT/apps/mobile-shell/android/app/.cxx/sepzok-needle-prebuilt"
SRC="$ROOT/apps/mobile-shell/android/app/src/main/cpp/needle"
NEEDLE_A_URL="https://huggingface.co/Cactus-Compute/needle2/resolve/main/android-arm64/libneedle.a"

log() { echo "$*" >&2; }

if [ ! -x "$CMAKE_BIN" ] || [ ! -x "$NINJA" ]; then
  log "Need Android SDK cmake $CMAKE_VER under $SDK/cmake/$CMAKE_VER"
  exit 1
fi
if [ ! -f "$NDK/build/cmake/android.toolchain.cmake" ]; then
  log "Need NDK $NDK_VER at $NDK"
  exit 1
fi

mkdir -p "$VENDOR"
if [ ! -f "$VENDOR/libneedle.a" ]; then
  log "Downloading libneedle.a"
  curl -fsSL -o "$VENDOR/libneedle.a" "$NEEDLE_A_URL"
fi

mkdir -p "$BUILD" "$OUT"
"$CMAKE_BIN" -S "$SRC" -B "$BUILD" \
  -G Ninja \
  -DCMAKE_MAKE_PROGRAM="$NINJA" \
  -DCMAKE_TOOLCHAIN_FILE="$NDK/build/cmake/android.toolchain.cmake" \
  -DANDROID_ABI="$ABI" \
  -DANDROID_PLATFORM=android-24 \
  -DANDROID_NDK="$NDK" \
  -DANDROID_SUPPORT_FLEXIBLE_PAGE_SIZES=ON \
  -DCMAKE_BUILD_TYPE=Release \
  -DNEEDLE_LIB_DIR="$VENDOR"
"$CMAKE_BIN" --build "$BUILD"
cp "$BUILD/libsepzok_needle.so" "$OUT/libsepzok_needle.so"
if command -v readelf >/dev/null 2>&1; then
  bash "$ROOT/scripts/check-elf-16kb-align.sh" "$OUT/libsepzok_needle.so"
fi
log "Wrote $OUT/libsepzok_needle.so"
