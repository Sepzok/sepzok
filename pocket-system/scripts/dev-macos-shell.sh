#!/usr/bin/env bash
# Single default-port macos-shell: free 8791 then start.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
PORT="${PORT:-8791}"

if [[ "$PORT" == "8791" ]]; then
  if command -v lsof >/dev/null 2>&1; then
    # shellcheck disable=SC2046
    pids=$(lsof -nP -iTCP:"$PORT" -sTCP:LISTEN -t 2>/dev/null || true)
    if [[ -n "${pids}" ]]; then
      echo "dev-macos-shell: stopping prior listener(s) on ${PORT}: ${pids}" >&2
      # shellcheck disable=SC2086
      kill -TERM ${pids} 2>/dev/null || true
      sleep 0.4
      # shellcheck disable=SC2086
      kill -KILL ${pids} 2>/dev/null || true
    fi
  fi
  lock="${TMPDIR:-/tmp}/sepzok-macos-shell/127.0.0.1-${PORT}.lock"
  if [[ -f "$lock" ]]; then
    old=$(tr -d '[:space:]' <"$lock" || true)
    if [[ -n "$old" ]] && ! kill -0 "$old" 2>/dev/null; then
      rm -f "$lock"
    fi
  fi
fi

cd "$ROOT"
entry="${1:-apps/macos-shell/server.ts}"
exec node --import ./scripts/register-ts-resolve.mjs --experimental-strip-types \
  "$entry"
