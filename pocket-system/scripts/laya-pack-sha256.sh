#!/usr/bin/env bash
# Hash local Laya pack files and print Kotlin/TS FileEntry lines.
set -euo pipefail
ROOT="${1:-/tmp/laya-ml}"
for f in model.onnx rl_agent_config.json tokenizer/tokenizer.json tokenizer_config.json; do
  path="$ROOT/$f"
  base=$(basename "$f")
  if [[ ! -f "$path" ]]; then
    echo "missing $path" >&2
    continue
  fi
  sha=$(shasum -a 256 "$path" | awk '{print $1}')
  size=$(stat -f%z "$path" 2>/dev/null || stat -c%s "$path")
  echo "$base  sha256=$sha  bytes=$size"
done
