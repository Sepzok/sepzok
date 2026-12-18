#!/bin/sh
# Run the channel embed script when the selected configuration sets one.
set -eu
script="${SEPZOK_CHANNEL_EMBED_SCRIPT:-}"
if [ -z "$script" ]; then
  exit 0
fi
exec /bin/sh "$script"
