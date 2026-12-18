#!/usr/bin/env bash
# Fetch pinned sherpa-onnx Android AAR for mobile-shell (arm64-v8a JNI inside AAR).
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
# shellcheck source=scripts/lib/speech-engine-field.sh
source "$ROOT/scripts/lib/speech-engine-field.sh"
LIBS="$ROOT/apps/mobile-shell/android/app/libs"
VERSION="$(speech_engine_field version "$ROOT")"
AAR_NAME="sherpa-onnx-${VERSION}.aar"
DEST="$LIBS/$AAR_NAME"
TMP="$DEST.part"
# From https://github.com/k2-fsa/sherpa-onnx/releases/tag/v1.13.5
EXPECTED_SHA256="${POCKET_SHERPA_ONNX_SHA256:-6419cd8bc983e0c4fab06067f0fe0313fdc0f7103818ac1e7a08d50787b7a82b}"

log() { echo "$*" >&2; }

sha256_file() {
  if command -v shasum >/dev/null 2>&1; then
    shasum -a 256 "$1" | awk '{print $1}'
  else
    sha256sum "$1" | awk '{print $1}'
  fi
}

verify_aar_file() {
  local file="$1"
  if [ ! -f "$file" ] || [ ! -s "$file" ]; then
    return 1
  fi
  if ! unzip -t "$file" >/dev/null 2>&1; then
    log "Invalid AAR zip: $file"
    return 1
  fi
  if [ -n "$EXPECTED_SHA256" ]; then
    local got
    got="$(sha256_file "$file")"
    if [ "$got" != "$EXPECTED_SHA256" ]; then
      log "SHA256 mismatch for $(basename "$file")"
      log "  expected: $EXPECTED_SHA256"
      log "  got:      $got"
      return 1
    fi
  fi
  return 0
}

verify_aar() {
  verify_aar_file "$DEST"
}

promote_part_to_dest() {
  mv "$TMP" "$DEST"
}

download_aar() {
  mkdir -p "$LIBS"
  local url="https://github.com/k2-fsa/sherpa-onnx/releases/download/v${VERSION}/${AAR_NAME}"
  local urls=(
    "$url"
    "https://mirror.ghproxy.com/$url"
    "https://ghproxy.net/$url"
  )
  for u in "${urls[@]}"; do
    log "Trying $u"
    if curl -fSL --retry 3 --retry-delay 2 --connect-timeout 30 --max-time 7200 \
      -C - "$u" -o "$TMP" && verify_aar_file "$TMP"; then
      promote_part_to_dest
      log "Saved $DEST"
      return 0
    fi
    rm -f "$TMP"
  done
  if command -v gh >/dev/null 2>&1; then
    log "Trying gh release download…"
    if gh release download "v${VERSION}" -R k2-fsa/sherpa-onnx -p "$AAR_NAME" -O "$TMP" \
      && verify_aar_file "$TMP"; then
      promote_part_to_dest
      log "Saved $DEST (gh)"
      return 0
    fi
    rm -f "$TMP"
  fi
  return 1
}

if verify_aar; then
  log "Already present: $DEST"
  exit 0
fi

if [ -f "$TMP" ] && verify_aar_file "$TMP"; then
  promote_part_to_dest
  log "Promoted resumed download: $DEST"
  exit 0
fi

if ! download_aar; then
  if [ -f "$TMP" ]; then
    log "Partial download kept at $TMP — re-run this script to resume." >&2
  fi
  log "Failed to fetch $AAR_NAME" >&2
  exit 1
fi

if [ -z "$EXPECTED_SHA256" ]; then
  log "Tip: pin POCKET_SHERPA_ONNX_SHA256=$(sha256_file "$DEST") in this script."
fi
