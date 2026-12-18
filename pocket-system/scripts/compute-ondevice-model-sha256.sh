#!/usr/bin/env bash
# Download a ModelScope GGUF (or pack file) and print size + sha256 for catalog.ts / LlmModelManifest.kt.
set -euo pipefail
if [[ $# -lt 1 ]]; then
  echo "Usage: $0 <modelscope-resolve-url> [output-file]" >&2
  echo "Example: $0 'https://www.modelscope.cn/models/Qwen/Qwen3-0.6B-GGUF/resolve/master/Qwen3-0.6B-Q8_0.gguf'" >&2
  exit 1
fi
URL="$1"
OUT="${2:-$(basename "${URL%%\?*}")}"
curl -fSL --retry 3 --connect-timeout 30 --max-time 7200 "$URL" -o "$OUT"
BYTES=$(wc -c <"$OUT" | tr -d ' ')
SHA=$(shasum -a 256 "$OUT" | awk '{print $1}')
echo "file=$OUT"
echo "sizeBytes=$BYTES"
echo "sha256=$SHA"
