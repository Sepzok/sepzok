#!/usr/bin/env bash
# Slim-vendor llama.cpp (ggml + inference). No Gradle FetchContent.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
DEST="$ROOT/vendor/llama.cpp"
# Pin: ggml-org/llama.cpp tag. Needs qwen35 (Qwen 3.5); baseline arm64-v8a only; no armv8.7a.
TAG="${POCKET_LLAMA_TAG:-b9222}"
TMP="$(mktemp -d)"
cleanup() { rm -rf "$TMP"; }
trap cleanup EXIT

log() {
  echo "$*" >&2
}

tarball_ok() {
  local tgz="$1"
  [ -f "$tgz" ] && tar -tzf "$tgz" >/dev/null 2>&1
}

download_to() {
  local dest="$1"
  shift
  for url in "$@"; do
    log "Trying $url"
    if curl -C - -fSL --retry 3 --retry-delay 3 --connect-timeout 45 --max-time 7200 \
      "$url" -o "$dest" && tarball_ok "$dest"; then
      return 0
    fi
    rm -f "$dest"
  done
  return 1
}

fetch_tarball() {
  local tgz="${POCKET_LLAMA_TGZ:-$TMP/llama.tgz}"
  if tarball_ok "$tgz"; then
    log "Using tarball: $tgz"
    printf '%s' "$tgz"
    return 0
  fi
  local gh="https://github.com/ggml-org/llama.cpp/archive/refs/tags/${TAG}.tar.gz"
  local urls=(
    "$gh"
    "https://codeload.github.com/ggml-org/llama.cpp/tar.gz/refs/tags/${TAG}"
    "https://mirror.ghproxy.com/${gh}"
    "https://ghproxy.net/${gh}"
  )
  log "Downloading llama.cpp ${TAG} tarball…"
  if ! download_to "$tgz" "${urls[@]}"; then
    log "All tarball mirrors failed"
    return 1
  fi
  printf '%s' "$tgz"
}

fetch_git() {
  log "Trying git shallow clone…"
  if git clone --depth 1 --branch "$TAG" --single-branch \
    https://github.com/ggml-org/llama.cpp.git "$TMP/src" 2>/dev/null; then
    return 0
  fi
  rm -rf "$TMP/src"
  git clone --depth 1 --single-branch https://github.com/ggml-org/llama.cpp.git "$TMP/src"
}

log "Vendoring llama.cpp $TAG into vendor/llama.cpp"
if [ -f "$TMP/src/CMakeLists.txt" ]; then
  :
elif tarball_ok "${POCKET_LLAMA_TGZ:-}"; then
  tgz="$(fetch_tarball)"
  mkdir -p "$TMP/src"
  tar -xzf "$tgz" -C "$TMP/src" --strip-components=1
elif command -v curl >/dev/null 2>&1; then
  if tgz="$(fetch_tarball)"; then
    mkdir -p "$TMP/src"
    tar -xzf "$tgz" -C "$TMP/src" --strip-components=1
  elif command -v git >/dev/null 2>&1; then
    fetch_git
  else
    log "Need curl or git to fetch llama.cpp"
    exit 1
  fi
elif command -v git >/dev/null 2>&1; then
  fetch_git
else
  log "Need curl or git to fetch llama.cpp"
  exit 1
fi

if [ ! -f "$TMP/src/CMakeLists.txt" ]; then
  log "Fetched tree missing CMakeLists.txt"
  exit 1
fi

rm -rf "$DEST"
mkdir -p "$DEST"
# Keep only what CMake needs to build libllama for Android.
for path in \
  CMakeLists.txt \
  LICENSE \
  src \
  include \
  ggml \
  cmake \
  common/CMakeLists.txt \
  vendor \
  tools/mtmd
do
  if [ -e "$TMP/src/$path" ]; then
    mkdir -p "$DEST/$(dirname "$path")"
    cp -R "$TMP/src/$path" "$DEST/$path"
  fi
done
# Drop tests / examples / mtmd CLIs that inflate the tree.
rm -rf "$DEST/ggml/examples" "$DEST/tests" "$DEST/examples" \
  "$DEST/tools/mtmd/debug/mtmd-debug.cpp" "$DEST/tools/mtmd/mtmd-cli.cpp" \
  "$DEST/tools/mtmd/deprecation-warning.cpp" || true
printf '%s\n' "$TAG" > "$DEST/UPSTREAM_TAG"
printf 'https://github.com/ggml-org/llama.cpp/tree/%s\n' "$TAG" > "$DEST/UPSTREAM.txt"
PATCH="$ROOT/scripts/patches/llama-b9222-minicpm5-vocab.patch"
if [ ! -f "$PATCH" ]; then
  log "Missing MiniCPM5 vocab patch: $PATCH"
  exit 1
fi
if ! patch -d "$DEST" -p1 < "$PATCH"; then
  log "MiniCPM5 vocab patch failed to apply on llama.cpp $TAG"
  exit 1
fi
log "Wrote $DEST (tag $TAG, MiniCPM5 vocab)"
