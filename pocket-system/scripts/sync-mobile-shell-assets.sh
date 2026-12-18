#!/usr/bin/env bash
# Build Sepzok web (android mode) and copy into mobile-shell Android assets/.
# Contents live at assets/ root so Vite absolute paths (/assets/..., /icons/...) resolve
# under WebViewAssetLoader https://appassets.androidplatform.net/...
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd -P)"
ASSETS_KIND="${ASSETS_KIND:-full}"
if [ "$ASSETS_KIND" = "player" ]; then
  ASSETS="$ROOT/apps/mobile-shell/android/app/src/player/assets"
elif [ "$ASSETS_KIND" = "store" ]; then
  ASSETS="$ROOT/apps/mobile-shell/android/app/src/store/assets"
else
  ASSETS="$ROOT/apps/mobile-shell/android/app/src/full/assets"
fi

cd "$ROOT"

if [ "${CI:-}" = "true" ] || [ ! -d node_modules ]; then
  npm ci
fi

if [ -z "${VITE_CHANNEL_ID:-}" ]; then
  echo "Android sync requires VITE_CHANNEL_ID" >&2
  exit 2
fi
# Gradle reads the generated module/channel config; write it before any asset work.
node "$ROOT/packages/plugin-tools/write-android-modules.mjs"
# shellcheck disable=SC1090
eval "$(node "$ROOT/scripts/lib/android-channel-sync.mjs" --shell "$VITE_CHANNEL_ID")"
if [ -z "${VITE_PREFER_OFFICIAL_CLOUD:-}" ]; then
  export VITE_PREFER_OFFICIAL_CLOUD="$CHANNEL_PREFER_OFFICIAL"
fi
CLOUD_PROVIDER_KIND="$VITE_CLOUD_PROVIDER"
echo "Android sync: channel $VITE_CHANNEL_ID region $CHANNEL_REGION cloud $VITE_CLOUD_REGION provider $CLOUD_PROVIDER_KIND"

# Open channels have no official cloud. Player assets never wire an API root either.
if [ "$ASSETS_KIND" = "player" ] || [ "$CLOUD_PROVIDER_KIND" = "none" ]; then
  unset VITE_CLOUD_API_BASE VITE_CLOUD_PROVIDER VITE_CLOUD_SUPABASE_URL VITE_CLOUD_SUPABASE_ANON_KEY \
    VITE_CLOUD_TCB_ENV_ID VITE_CLOUD_TCB_PUBLISHABLE_KEY VITE_DIAGNOSTICS_FEEDBACK_URL || true
  echo "Android sync: official cloud roots cleared"
else
  echo "Android sync channel $VITE_CHANNEL_ID has cloud provider $CLOUD_PROVIDER_KIND; this tree builds channels without an official cloud" >&2
  exit 2
fi

echo "Android sync: VITE_PREFER_OFFICIAL_CLOUD=${VITE_PREFER_OFFICIAL_CLOUD:-unset} (0|own = 自带 AI 优先, 1|cloud = 官方云优先; unset follows bake)"

# Draw stays in only when the channel list includes module-draw.
# VITE_HOST_MODULES applies to the dev server only.
export VITE_HOST_MODULES="${VITE_HOST_MODULES:-1}"
echo "Android sync: VITE_HOST_MODULES=${VITE_HOST_MODULES}"

if [ "$ASSETS_KIND" = "player" ]; then
  npm run build:android-player
else
  npm run build:android
fi

mkdir -p "$ASSETS"
# Keep directory; remove previous SPA files (preserve .gitkeep).
find "$ASSETS" -mindepth 1 ! -name '.gitkeep' \
  -print0 | xargs -0 rm -rf

cp -R "$ROOT/dist/." "$ASSETS/"

if [ "$ASSETS_KIND" = "player" ]; then
  # Player has no help UI; screenshots must not ride into the embedded template APK.
  rm -rf "$ASSETS/asset-kits" "$ASSETS/packages" \
    "$ASSETS/agent-constraints" "$ASSETS/official-apps" "$ASSETS/help" \
    "$ASSETS/legal" || true
  mkdir -p "$ASSETS/player"
  rm -f "$ASSETS/player/bundled.sepzok.json"
  if [ ! -f "$ASSETS/player/bundled.app.json" ]; then
    cat > "$ASSETS/player/bundled.app.json" <<'JSON'
{"format":"sepzok-app","version":1,"exportedAt":"1970-01-01T00:00:00.000Z","app":{"name":"应用","files":{"index.html":"<html><body></body></html>"},"entry":"index.html"}}
JSON
  fi
  if [ ! -f "$ASSETS/player/export-meta.json" ]; then
    printf '%s\n' '{"id":"player-bundled","name":"应用"}' > "$ASSETS/player/export-meta.json"
  fi
  node "$ROOT/scripts/neutralize-player-assets.mjs" "$ASSETS"
fi

if [ ! -f "$ASSETS/index.html" ]; then
  echo "sync failed: $ASSETS/index.html missing" >&2
  exit 1
fi

if [ "$ASSETS_KIND" != "player" ]; then
  # help/doc_assets: illustrated.json always. Open channels that list help-media also
  # keep screenshots and videos. site/ is removed. See check-android-pack-deny.mjs.
  node "$ROOT/scripts/check-android-pack-deny.mjs" --strip-and-assert "$ASSETS"
  node "$ROOT/scripts/write-android-sync-manifest.mjs"
fi

echo "Synced dist → $ASSETS"
