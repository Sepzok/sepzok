#!/usr/bin/env bash
# Continuous SPA → macos-store www sync (vite build --watch).
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

if [ "${CI:-}" = "true" ] || [ ! -d node_modules ]; then
  npm ci
fi

if [ -z "${VITE_CHANNEL_ID:-}" ]; then
  echo "macos watch requires VITE_CHANNEL_ID" >&2
  exit 2
fi
# shellcheck disable=SC1090
eval "$(node "$ROOT/scripts/lib/android-channel-sync.mjs" --shell "$VITE_CHANNEL_ID")"
if [ "$CHANNEL_PLATFORM" != "macos" ]; then
  echo "macos watch channel $VITE_CHANNEL_ID is not a macos channel" >&2
  exit 2
fi
if [ -z "${VITE_PREFER_OFFICIAL_CLOUD:-}" ]; then
  export VITE_PREFER_OFFICIAL_CLOUD="$CHANNEL_PREFER_OFFICIAL"
fi

if [ "$VITE_CLOUD_PROVIDER" = "none" ] || [ "${POCKET_MACOS_CLOUD:-1}" = "0" ]; then
  unset VITE_CLOUD_API_BASE VITE_CLOUD_TCB_ENV_ID VITE_CLOUD_TCB_PUBLISHABLE_KEY VITE_DIAGNOSTICS_FEEDBACK_URL || true
  echo "macos watch: official cloud roots cleared"
elif [ "$VITE_CLOUD_PROVIDER" = "cloudbase" ]; then
  # shellcheck source=scripts/lib/cloud-l2-env.sh
  source "${SEPZOK_ASSEMBLY_ROOT:?Set SEPZOK_ASSEMBLY_ROOT}/private/scripts/lib/cloud-l2-env.sh"
  echo "macos watch: cloud L2 enabled (api=${VITE_CLOUD_API_BASE})"
elif [ "$VITE_CLOUD_PROVIDER" = "supabase" ]; then
  echo "macos watch: channel $VITE_CHANNEL_ID region $VITE_CLOUD_REGION provider supabase"
else
  echo "macos watch channel $VITE_CHANNEL_ID has no cloudProvider" >&2
  exit 2
fi

echo "macos watch: VITE_PREFER_OFFICIAL_CLOUD=${VITE_PREFER_OFFICIAL_CLOUD:-unset}"
exec node "$ROOT/scripts/watch-macos-store-assets.mjs"
