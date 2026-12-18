#!/bin/bash
# Double-click: ensure device hub is up, then open Android page.
set -euo pipefail
cd "$(dirname "$0")/../.."
export PATH="/usr/bin:/bin:/usr/sbin:/sbin:/opt/homebrew/bin:/usr/local/bin:$PATH"
PORT="${DEV_DEVICE_HUB_PORT:-39188}"
URL="http://127.0.0.1:${PORT}/android"

if curl -sf "http://127.0.0.1:${PORT}/api/health" >/dev/null 2>&1; then
  open "$URL"
  exit 0
fi

echo "Starting dev-device-hub on http://127.0.0.1:${PORT}/"
echo "Close this window to stop the server."
(
  for _ in 1 2 3 4 5 6 7 8 9 10 11 12 13 14 15; do
    if curl -sf "http://127.0.0.1:${PORT}/api/health" >/dev/null 2>&1; then
      open "$URL"
      exit 0
    fi
    sleep 0.2
  done
  echo "Server did not become ready; open $URL manually." >&2
) &
exec node scripts/dev-device-hub/server.mjs
