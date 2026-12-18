#!/usr/bin/env bash
# Run a command with the channel's official cloud env.
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
if [ -z "${VITE_CHANNEL_ID:-}" ]; then
  echo "dev cloud env requires VITE_CHANNEL_ID" >&2
  exit 2
fi
# shellcheck disable=SC1090
eval "$(node "$ROOT/scripts/lib/android-channel-sync.mjs" --shell "$VITE_CHANNEL_ID")"
if [ -z "${VITE_PREFER_OFFICIAL_CLOUD:-}" ]; then
  export VITE_PREFER_OFFICIAL_CLOUD="$CHANNEL_PREFER_OFFICIAL"
fi
if [ "$VITE_CLOUD_PROVIDER" = "cloudbase" ]; then
  # shellcheck source=scripts/lib/cloud-l2-env.sh
  source "${SEPZOK_ASSEMBLY_ROOT:?Set SEPZOK_ASSEMBLY_ROOT}/private/scripts/lib/cloud-l2-env.sh"
  echo "dev cloud L2: channel $VITE_CHANNEL_ID api=${VITE_CLOUD_API_BASE}"
elif [ "$VITE_CLOUD_PROVIDER" = "supabase" ]; then
  echo "dev cloud: channel $VITE_CHANNEL_ID region $VITE_CLOUD_REGION provider supabase"
else
  echo "dev cloud env: channel $VITE_CHANNEL_ID has no official provider" >&2
  exit 2
fi
exec "$@"
