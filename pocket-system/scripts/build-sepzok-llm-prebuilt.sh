#!/usr/bin/env bash
# Compile libsepzok_llm.so once (NDK arm64) into jniLibs. Later APK builds
# package that file and do not run CMake unless POCKET_LLM_FROM_SOURCE=1.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
ABI="arm64-v8a"
NDK_VER="27.2.12479018"
CMAKE_VER="3.22.1"
SDK="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-$HOME/Library/Android/sdk}}"
NDK="$SDK/ndk/$NDK_VER"
CMAKE_BIN="$SDK/cmake/$CMAKE_VER/bin/cmake"
NINJA="$SDK/cmake/$CMAKE_VER/bin/ninja"
OUT="$ROOT/apps/mobile-shell/android/app/src/main/jniLibs/$ABI"
BUILD="$ROOT/apps/mobile-shell/android/app/.cxx/sepzok-llm-prebuilt"
SRC="$ROOT/apps/mobile-shell/android/app/src/main/cpp"
TAG_FILE="$ROOT/vendor/llama.cpp/UPSTREAM_TAG"

log() { echo "$*" >&2; }

if [ ! -x "$CMAKE_BIN" ] || [ ! -x "$NINJA" ]; then
  log "Need Android SDK cmake $CMAKE_VER under $SDK/cmake/$CMAKE_VER"
  exit 1
fi
if [ ! -f "$NDK/build/cmake/android.toolchain.cmake" ]; then
  log "Need NDK $NDK_VER at $NDK"
  exit 1
fi
if [ ! -f "$ROOT/vendor/llama.cpp/CMakeLists.txt" ]; then
  chmod +x "$ROOT/scripts/vendor-llamacpp.sh"
  "$ROOT/scripts/vendor-llamacpp.sh"
fi

HOST_PREBUILT="$(echo "$NDK"/toolchains/llvm/prebuilt/*)"
STRIP=""
for cand in $HOST_PREBUILT; do
  if [ -x "$cand/bin/llvm-strip" ]; then
    STRIP="$cand/bin/llvm-strip"
    break
  fi
done

mkdir -p "$BUILD" "$OUT"
log "Configuring sepzok_llm ($ABI, NDK $NDK_VER)…"
"$CMAKE_BIN" -S "$SRC" -B "$BUILD" -G Ninja \
  -DCMAKE_MAKE_PROGRAM="$NINJA" \
  -DCMAKE_TOOLCHAIN_FILE="$NDK/build/cmake/android.toolchain.cmake" \
  -DANDROID_ABI="$ABI" \
  -DANDROID_PLATFORM=android-24 \
  -DANDROID_NDK="$NDK" \
  -DANDROID_SUPPORT_FLEXIBLE_PAGE_SIZES=ON \
  -DCMAKE_BUILD_TYPE=Release \
  -DGGML_OPENMP=OFF \
  -DLLAMA_BUILD_TESTS=OFF \
  -DLLAMA_BUILD_EXAMPLES=OFF \
  -DLLAMA_BUILD_SERVER=OFF \
  -DLLAMA_BUILD_COMMON=OFF \
  -DLLAMA_BUILD_TOOLS=OFF \
  -DGGML_NATIVE=OFF \
  -DGGML_CPU_ARM_ARCH=armv8.2-a+dotprod+fp16 \
  -DBUILD_SHARED_LIBS=OFF \
  -DPOCKET_LLAMA_DIR="$ROOT/vendor/llama.cpp"

log "Building sepzok_llm…"
"$CMAKE_BIN" --build "$BUILD" --target sepzok_llm

SO="$(find "$BUILD" -name 'libsepzok_llm.so' -type f | head -n 1)"
if [ -z "$SO" ] || [ ! -f "$SO" ]; then
  log "cmake finished but libsepzok_llm.so was not produced under $BUILD"
  exit 1
fi
cp "$SO" "$OUT/libsepzok_llm.so"
if [ -n "$STRIP" ]; then
  "$STRIP" --strip-unneeded "$OUT/libsepzok_llm.so"
fi
bash "$ROOT/scripts/check-elf-16kb-align.sh" "$OUT/libsepzok_llm.so"

TAG="unknown"
if [ -f "$TAG_FILE" ]; then
  TAG="$(tr -d '[:space:]' < "$TAG_FILE")"
fi
SHA="$(shasum -a 256 "$OUT/libsepzok_llm.so" | awk '{print $1}')"
python3 - "$OUT/PREBUILT.json" "$TAG" "$NDK_VER" "$ABI" "$SHA" <<'PY'
import json, sys
from datetime import datetime, timezone
dest, tag, ndk, abi, sha = sys.argv[1:6]
payload = {
    "lib": "libsepzok_llm.so",
    "llamaTag": tag,
    "ndk": ndk,
    "abi": abi,
    "sha256": sha,
    "builtAt": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
}
open(dest, "w", encoding="utf-8").write(json.dumps(payload, indent=2) + "\n")
PY
log "Wrote $OUT/libsepzok_llm.so ($SHA)"
log "Manifest $OUT/PREBUILT.json (llama $TAG)"
