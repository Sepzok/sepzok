#!/usr/bin/env bash
# Slim-vendor leejet/stable-diffusion.cpp (ggml + inference). No Gradle FetchContent.
# Pin: commit on master (2026-08-27). Needs --recurse-submodules for ggml.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
DEST="$ROOT/vendor/stable-diffusion.cpp"
REV="${POCKET_SDCPP_REV:-be0e34480dad}"
TMP="$(mktemp -d)"
cleanup() { rm -rf "$TMP"; }
trap cleanup EXIT

log() {
  echo "$*" >&2
}

fetch_git() {
  local dest="$1"
  log "Cloning stable-diffusion.cpp $REV (with submodules)…"
  if git clone --filter=blob:none --recurse-submodules \
    https://github.com/leejet/stable-diffusion.cpp.git "$dest"; then
    git -C "$dest" checkout --detach "$REV"
    git -C "$dest" submodule update --init --recursive
    return 0
  fi
  rm -rf "$dest"
  return 1
}

log "Vendoring stable-diffusion.cpp $REV into vendor/stable-diffusion.cpp"
if [ -f "$TMP/src/CMakeLists.txt" ] && [ -d "$TMP/src/ggml" ]; then
  :
elif command -v git >/dev/null 2>&1; then
  fetch_git "$TMP/src"
else
  log "Need git to fetch stable-diffusion.cpp (ggml is a submodule)"
  exit 1
fi

if [ ! -f "$TMP/src/CMakeLists.txt" ]; then
  log "Fetched tree missing CMakeLists.txt"
  exit 1
fi
if [ ! -f "$TMP/src/include/stable-diffusion.h" ]; then
  log "Fetched tree missing include/stable-diffusion.h"
  exit 1
fi
if [ ! -f "$TMP/src/ggml/CMakeLists.txt" ]; then
  log "Fetched tree missing ggml (run with --recurse-submodules)"
  exit 1
fi

rm -rf "$DEST"
mkdir -p "$DEST"
for path in \
  CMakeLists.txt \
  LICENSE \
  src \
  include \
  ggml \
  cmake \
  thirdparty
do
  if [ -e "$TMP/src/$path" ]; then
    mkdir -p "$DEST/$(dirname "$path")"
    cp -R "$TMP/src/$path" "$DEST/$path"
  fi
done
rm -rf \
  "$DEST/ggml/examples" \
  "$DEST/thirdparty/libwebp" \
  "$DEST/thirdparty/libwebm" \
  "$DEST/examples" \
  "$DEST/docs" \
  "$DEST/tests" || true
printf '%s\n' "$REV" > "$DEST/UPSTREAM_TAG"
printf 'https://github.com/leejet/stable-diffusion.cpp/tree/%s\n' "$REV" > "$DEST/UPSTREAM.txt"
log "Wrote $DEST (rev $REV)"
