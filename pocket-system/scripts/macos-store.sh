#!/usr/bin/env bash
# Run SepzokStore with Xcode toolchain (Command Line Tools lack XCTest).
# Default: start SPA watch (sync on every change), wait for first pack, launch UI.
# Native app reloads when www/.macos-sync-stamp updates.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
WWW="$ROOT/apps/macos-store/Sources/SepzokStore/www"
STAMP="$WWW/.macos-sync-stamp"
PKG="$ROOT/apps/macos-store"
export DEVELOPER_DIR="${DEVELOPER_DIR:-/Applications/Xcode.app/Contents/Developer}"
if [[ ! -d "$DEVELOPER_DIR" ]]; then
  echo "macos-store: need Xcode at $DEVELOPER_DIR" >&2
  exit 1
fi

# Prefer Xcode's swift via xcrun (PATH may still point at older CLT).
swift_x() {
  xcrun --sdk macosx swift "$@"
}

MODE="${1:-run}"
WATCH_PID=""

cleanup() {
  if [[ -n "${WATCH_PID}" ]] && kill -0 "${WATCH_PID}" 2>/dev/null; then
    echo "macos-store: stopping SPA watch (pid ${WATCH_PID})"
    kill "${WATCH_PID}" 2>/dev/null || true
    wait "${WATCH_PID}" 2>/dev/null || true
  fi
}
trap cleanup EXIT INT TERM

# Always prefer the synced Sources tree over a stale Bundle.module copy.
export SEPZOK_MAC_WWW="${SEPZOK_MAC_WWW:-$WWW}"

stop_running_ui() {
  if pgrep -qx SepzokStore 2>/dev/null; then
    echo "macos-store: quitting previous SepzokStore …"
    pkill -x SepzokStore 2>/dev/null || true
    sleep 0.4
  fi
}

# Drop .build when the active Swift differs from the one that produced it
# (CLT 6.2.x vs Xcode 6.3.x → "module compiled with … cannot be imported").
ensure_swift_build_cache() {
  local ver stamp
  ver="$(swift_x --version 2>&1 | head -1 | tr -d '\r')"
  stamp="$PKG/.build/.sepzok-swift-version"
  if [[ -f "$stamp" ]] && [[ "$(cat "$stamp")" == "$ver" ]]; then
    return 0
  fi
  if [[ -d "$PKG/.build" ]]; then
    echo "macos-store: Swift toolchain changed — cleaning .build"
    echo "  was: $(cat "$stamp" 2>/dev/null || echo '(none)')"
    echo "  now: $ver"
    rm -rf "$PKG/.build"
  fi
  mkdir -p "$PKG/.build"
  printf '%s\n' "$ver" > "$stamp"
}

start_spa_watch() {
  if [[ "${SKIP_MACOS_SYNC:-0}" == "1" ]]; then
    echo "macos-store: SKIP_MACOS_SYNC=1 — no SPA watch"
    return 0
  fi
  rm -f "$STAMP"
  echo "macos-store: starting SPA watch (sync on change) …"
  bash "$ROOT/scripts/watch-macos-store-assets.sh" &
  WATCH_PID=$!
  local i
  for i in $(seq 1 180); do
    if [[ -f "$STAMP" && -f "$WWW/index.html" ]]; then
      echo "macos-store: first SPA pack ready"
      return 0
    fi
    if ! kill -0 "${WATCH_PID}" 2>/dev/null; then
      echo "macos-store: SPA watch exited before first pack" >&2
      WATCH_PID=""
      exit 1
    fi
    sleep 0.5
  done
  echo "macos-store: timed out waiting for first SPA pack" >&2
  exit 1
}

run_swift() {
  ensure_swift_build_cache
  if ! swift_x "$@"; then
    local ec=$?
    # One retry after a hard clean if the toolchain/module mismatch slipped through.
    echo "macos-store: swift failed ($ec) — cleaning .build and retrying once" >&2
    rm -rf "$PKG/.build"
    ensure_swift_build_cache
    swift_x "$@"
  fi
}

cd "$PKG"

shift || true
case "$MODE" in
  test)
    run_swift test "$@"
    ;;
  headless)
    # Product owner: BLE-capable .app (plist + entitlements). Bare swift run stays
    # a last-resort fallback when packaging is unavailable.
    OWNER_APP="${SEPZOK_REPLICA_OWNER_APP:-$ROOT/dist-macos/SepzokReplicaOwner.app}"
    # Use CFBundleExecutable so CoreBluetooth sees Info.plist + entitlements.
    OWNER_BIN="$OWNER_APP/Contents/MacOS/SepzokReplicaOwner"
    if [[ "${SEPZOK_REBUILD_REPLICA_OWNER:-0}" == "1" || ! -x "$OWNER_BIN" ]]; then
      echo "macos-store: packaging SepzokReplicaOwner.app …"
      bash "$ROOT/scripts/package-sepzok-replica-owner.sh"
    fi
    if [[ -x "$OWNER_BIN" ]]; then
      echo "macos-store: headless via $OWNER_BIN"
      exec "$OWNER_BIN" "$@"
    fi
    echo "macos-store: SepzokReplicaOwner.app missing — falling back to swift run" >&2
    if [[ "${SKIP_MACOS_SYNC:-0}" != "1" ]]; then
      bash "${SEPZOK_ASSEMBLY_ROOT:?SEPZOK_ASSEMBLY_ROOT unset}/private/scripts/sync-macos-store-assets.sh"
    fi
    run_swift run SepzokStoreHeadless "$@"
    ;;
  watch)
    exec bash "$ROOT/scripts/watch-macos-store-assets.sh"
    ;;
  run|*)
    start_spa_watch
    if [[ ! -f "$SEPZOK_MAC_WWW/index.html" ]]; then
      echo "macos-store: missing $SEPZOK_MAC_WWW/index.html" >&2
      exit 1
    fi
    # Same Node kit as Vite — Application Support/sepzok-data for external agents.
    node "$ROOT/scripts/seed-macos-sepzok-data-kit.mjs" || {
      echo "macos-store: failed to seed sepzok-data agent kit" >&2
      exit 1
    }
    stop_running_ui
    echo "macos-store: SEPZOK_MAC_WWW=$SEPZOK_MAC_WWW"
    echo "macos-store: $(swift_x --version 2>&1 | head -1)"
    run_swift run SepzokStore "$@"
    ;;
esac
