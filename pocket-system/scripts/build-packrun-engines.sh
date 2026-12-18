#!/usr/bin/env bash
# Build the neutral on-device engines used by packed apps.
# Output stays under player-template/build. Host libsepzok_*.so is not touched.
set -euo pipefail
export COPYFILE_DISABLE=1
# Neutral engines belong to the open experimental pack template, so the player channel is explicit here.
export VITE_CHANNEL_ID=android-player-oss-x-sideload
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
ABI="arm64-v8a"
NDK_VER="27.2.12479018"
CMAKE_VER="3.22.1"
SDK="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-$HOME/Library/Android/sdk}}"
NDK="$SDK/ndk/$NDK_VER"
CMAKE_BIN="$SDK/cmake/$CMAKE_VER/bin/cmake"
NINJA="$SDK/cmake/$CMAKE_VER/bin/ninja"
STAGE="$ROOT/apps/mobile-shell/android/player-template/build/neutral-engines"
GEN="$ROOT/apps/mobile-shell/android/player-template/build/generated/player-src/cpp"
PACKS="$ROOT/apps/mobile-shell/android/player-template/build/player-engine-packs.json"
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

node "$ROOT/scripts/generate-player-sources.mjs"

if [ ! -f "$ROOT/vendor/llama.cpp/CMakeLists.txt" ]; then
  chmod +x "$ROOT/scripts/vendor-llamacpp.sh"
  "$ROOT/scripts/vendor-llamacpp.sh"
fi
if [ ! -f "$ROOT/vendor/stable-diffusion.cpp/CMakeLists.txt" ]; then
  chmod +x "$ROOT/scripts/vendor-stable-diffusion-cpp.sh"
  "$ROOT/scripts/vendor-stable-diffusion-cpp.sh"
fi
mkdir -p "$ROOT/vendor/needle-android"
if [ ! -f "$ROOT/vendor/needle-android/libneedle.a" ]; then
  log "Downloading libneedle.a"
  curl -fsSL -o "$ROOT/vendor/needle-android/libneedle.a" "$NEEDLE_A_URL"
fi

HOST_PREBUILT="$(echo "$NDK"/toolchains/llvm/prebuilt/*)"
STRIP=""
for cand in $HOST_PREBUILT; do
  if [ -x "$cand/bin/llvm-strip" ]; then
    STRIP="$cand/bin/llvm-strip"
    break
  fi
done

cmake_one() {
  local name="$1"
  local src="$2"
  shift 2
  local build="$STAGE/cxx/$name"
  mkdir -p "$build"
  log "Configuring $name"
  "$CMAKE_BIN" -S "$src" -B "$build" -G Ninja \
    -DCMAKE_MAKE_PROGRAM="$NINJA" \
    -DCMAKE_TOOLCHAIN_FILE="$NDK/build/cmake/android.toolchain.cmake" \
    -DANDROID_ABI="$ABI" \
    -DANDROID_PLATFORM=android-24 \
    -DANDROID_NDK="$NDK" \
    -DANDROID_SUPPORT_FLEXIBLE_PAGE_SIZES=ON \
    -DCMAKE_BUILD_TYPE=Release \
    "$@"
  "$CMAKE_BIN" --build "$build" --target "$name"
  local so
  so="$(find "$build" -name "lib${name}.so" -type f | head -n 1)"
  if [ -z "$so" ] || [ ! -f "$so" ]; then
    log "cmake finished but lib${name}.so was not produced under $build"
    exit 1
  fi
  mkdir -p "$STAGE/$ABI"
  cp "$so" "$STAGE/$ABI/lib${name}.so"
  if [ -n "$STRIP" ]; then
    "$STRIP" --strip-unneeded "$STAGE/$ABI/lib${name}.so"
  fi
  bash "$ROOT/scripts/check-elf-16kb-align.sh" "$STAGE/$ABI/lib${name}.so"
}

cmake_one packrun_llm "$GEN" \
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

cmake_one packrun_needle "$GEN/needle" \
  -DNEEDLE_LIB_DIR="$ROOT/vendor/needle-android"

cmake_one packrun_image "$GEN/image" \
  -DSD_BUILD_EXAMPLES=OFF \
  -DSD_BUILD_SHARED_LIBS=OFF \
  -DSD_WEBP=OFF \
  -DSD_WEBM=OFF \
  -DGGML_OPENMP=OFF \
  -DGGML_NATIVE=OFF \
  -DGGML_CPU_ARM_ARCH=armv8.2-a+dotprod+fp16 \
  -DBUILD_SHARED_LIBS=OFF \
  -DPOCKET_SDCPP_DIR="$ROOT/vendor/stable-diffusion.cpp"

pack_one() {
  local key="$1"
  local lib="$2"
  local archive="$3"
  local tmp
  tmp="$(mktemp -d)"
  mkdir -p "$tmp/arm64-v8a" "$STAGE/packs"
  cp "$STAGE/$ABI/$lib" "$tmp/arm64-v8a/$lib"
  tar -cjf "$STAGE/packs/$archive" -C "$tmp" arm64-v8a
  rm -rf "$tmp"
  python3 - "$PACKS" "$key" "$archive" "$STAGE/packs/$archive" <<'PY'
import hashlib, json, pathlib, sys
dest, key, archive, path = sys.argv[1:5]
blob = pathlib.Path(path).read_bytes()
doc = {}
file = pathlib.Path(dest)
if file.is_file():
    doc = json.loads(file.read_text())
doc[key] = {
    "archive": archive,
    "sha256": hashlib.sha256(blob).hexdigest(),
    "bytes": len(blob),
}
file.parent.mkdir(parents=True, exist_ok=True)
file.write_text(json.dumps(doc, indent=2) + "\n")
PY
}

pack_one llm libpackrun_llm.so packrun-llm-b9222-arm64.tar.bz2
pack_one needle libpackrun_needle.so packrun-needle-needle2-arm64.tar.bz2
pack_one image libpackrun_image.so packrun-image-be0e34480dad-p4-arm64.tar.bz2

node "$ROOT/scripts/generate-player-sources.mjs"
log "Neutral engines staged at $STAGE/packs"
