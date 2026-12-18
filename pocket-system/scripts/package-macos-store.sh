#!/usr/bin/env bash
# Build a sideloadable Sepzok Desktop .app + zip for the phone download guide.
# Not notarized App Store delivery — Development identity when available.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
if [ -z "${VITE_CHANNEL_ID:-}" ]; then
  echo "package-macos-store: 需要设置 VITE_CHANNEL_ID" >&2
  exit 2
fi
# shellcheck disable=SC1090
eval "$(node "$ROOT/scripts/lib/android-channel-sync.mjs" --shell "$VITE_CHANNEL_ID")"
if [ "$CHANNEL_PLATFORM" != "macos" ]; then
  echo "package-macos-store: 渠道 $VITE_CHANNEL_ID 不是 macos 渠道（platform=${CHANNEL_PLATFORM}）" >&2
  exit 2
fi
if [ -z "${CHANNEL_APPLICATION_ID:-}" ]; then
  echo "package-macos-store: 渠道 $VITE_CHANNEL_ID 缺少 applicationId" >&2
  exit 2
fi
BUNDLE_ID="$CHANNEL_APPLICATION_ID"
PKG="$ROOT/apps/macos-store"
OUT_DIR="${POCKET_MACOS_PACKAGE_OUT:-$ROOT/dist-macos}"
APP_NAME="Sepzok Desktop"
export DEVELOPER_DIR="${DEVELOPER_DIR:-/Applications/Xcode.app/Contents/Developer}"
if [[ ! -d "$DEVELOPER_DIR" ]]; then
  echo "package-macos-store: need Xcode at $DEVELOPER_DIR" >&2
  exit 1
fi

swift_x() {
  xcrun --sdk macosx swift "$@"
}

echo "package-macos-store: sync SPA …"
bash "${SEPZOK_ASSEMBLY_ROOT:?SEPZOK_ASSEMBLY_ROOT unset}/private/scripts/sync-macos-store-assets.sh"
echo "package-macos-store: apple assemble …"
node "$ROOT/packages/plugin-tools/generate-apple.mjs"

echo "package-macos-store: swift build -c release …"
cd "$PKG"
rm -rf .build/release/SepzokStore .build/arm64-apple-macosx/release/SepzokStore 2>/dev/null || true
swift_x build -c release --product SepzokStore

BIN=""
for candidate in \
  "$PKG/.build/release/SepzokStore" \
  "$PKG/.build/arm64-apple-macosx/release/SepzokStore" \
  "$PKG/.build/x86_64-apple-macosx/release/SepzokStore"
do
  if [[ -x "$candidate" ]]; then
    BIN="$candidate"
    break
  fi
done
if [[ -z "$BIN" ]]; then
  echo "package-macos-store: SepzokStore binary missing after release build" >&2
  find "$PKG/.build" -name SepzokStore -type f 2>/dev/null | head
  exit 1
fi

APP_ROOT="$OUT_DIR/${APP_NAME}.app"
rm -rf "$APP_ROOT"
mkdir -p "$APP_ROOT/Contents/MacOS" "$APP_ROOT/Contents/Resources"

cp "$BIN" "$APP_ROOT/Contents/MacOS/SepzokStore"
chmod +x "$APP_ROOT/Contents/MacOS/SepzokStore"

# Bundle SPA + MCP entry so a machine without the repo can still seed / talk MCP after open.
mkdir -p "$APP_ROOT/Contents/Resources/www"
if [[ -d "$PKG/Sources/SepzokStore/www" ]]; then
  rsync -a --delete "$PKG/Sources/SepzokStore/www/" "$APP_ROOT/Contents/Resources/www/"
fi
mkdir -p "$APP_ROOT/Contents/Resources/mcp" "$APP_ROOT/Contents/Resources/kit"
# Flat MCP entry: core beside the server so the zip works without the repo tree.
cp "$ROOT/scripts/lib/sepzok-desktop-mcp-core.mjs" "$APP_ROOT/Contents/Resources/mcp/sepzok-desktop-mcp-core.mjs"
# Rewrite import path for the flat layout.
sed 's|./lib/sepzok-desktop-mcp-core.mjs|./sepzok-desktop-mcp-core.mjs|' \
  "$ROOT/scripts/sepzok-desktop-mcp.mjs" > "$APP_ROOT/Contents/Resources/mcp/sepzok-desktop-mcp.mjs"
cp "$ROOT/scripts/lib/sepzok-data-app-create.mjs" "$APP_ROOT/Contents/Resources/kit/create-app.mjs"
cat > "$APP_ROOT/Contents/Resources/Install-MCP.command" <<'INSTALL'
#!/bin/bash
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
DATA="$HOME/Library/Application Support/sepzok-data"
MCP_JSON="$HOME/.cursor/mcp.json"
mkdir -p "$DATA" "$(dirname "$MCP_JSON")"
cp -f "$HERE/kit/create-app.mjs" "$DATA/create-app.mjs"
# Minimal AGENTS marker so users know this tree is the desktop library.
if [[ ! -f "$DATA/AGENTS.md" ]]; then
  printf '%s\n' '<!-- pocket-desktop-agent-kit -->' '# Sepzok desktop library' 'Use Cursor MCP server `sepzok` (create / list / verify).' > "$DATA/AGENTS.md"
fi
NODE_BIN="$(command -v node || true)"
if [[ -z "$NODE_BIN" ]]; then
  osascript -e 'display alert "需要 Node.js" message "请先安装 Node.js，再双击 Install-MCP.command。"'
  exit 1
fi
python3 - "$MCP_JSON" "$NODE_BIN" "$HERE/mcp/sepzok-desktop-mcp.mjs" "$DATA" <<'PY'
import json, pathlib, sys
path, node, script, data = map(pathlib.Path, sys.argv[1:5])
root = {"mcpServers": {}}
if path.exists():
    try:
        root = json.loads(path.read_text())
    except Exception:
        root = {"mcpServers": {}}
root.setdefault("mcpServers", {})
root["mcpServers"]["sepzok"] = {
    "command": str(node),
    "args": [str(script)],
    "env": {"SEPZOK_DATA_DIR": str(data)},
}
path.write_text(json.dumps(root, indent=2) + "\n")
print(f"wrote {path}")
PY
osascript -e 'display alert "随造桌面 MCP 已装好" message "Cursor 里会出现 sepzok。打开随造桌面后即可配对手机。"'
APP="$(cd "$HERE/../.." && pwd)"
open "$APP"
INSTALL
chmod +x "$APP_ROOT/Contents/Resources/Install-MCP.command"

# Wrapper so first launch still prefers bundled www when env unset.
cat > "$APP_ROOT/Contents/MacOS/SepzokDesktop" <<'WRAP'
#!/bin/bash
HERE="$(cd "$(dirname "$0")" && pwd)"
RES="$(cd "$HERE/../Resources" && pwd)"
export SEPZOK_MAC_WWW="${SEPZOK_MAC_WWW:-$RES/www}"
export SEPZOK_DESKTOP_MCP="${SEPZOK_DESKTOP_MCP:-$RES/mcp/sepzok-desktop-mcp.mjs}"
export SEPZOK_BLE_OWNER=1
exec "$HERE/SepzokStore" "$@"
WRAP
chmod +x "$APP_ROOT/Contents/MacOS/SepzokDesktop"

cat > "$APP_ROOT/Contents/Info.plist" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleName</key>
  <string>${APP_NAME}</string>
  <key>CFBundleDisplayName</key>
  <string>${APP_NAME}</string>
  <key>CFBundleIdentifier</key>
  <string>${BUNDLE_ID}</string>
  <key>CFBundleVersion</key>
  <string>1.0.0</string>
  <key>CFBundleShortVersionString</key>
  <string>1.0.0</string>
  <key>CFBundleExecutable</key>
  <string>SepzokDesktop</string>
  <key>CFBundlePackageType</key>
  <string>APPL</string>
  <key>LSMinimumSystemVersion</key>
  <string>13.0</string>
  <key>NSHighResolutionCapable</key>
  <true/>
  <key>NSMicrophoneUsageDescription</key>
  <string>用于语音听写、电平与实时麦数据（轻应用 sepzok.speech）。</string>
  <key>NSBluetoothAlwaysUsageDescription</key>
  <string>用于附近设备发现与配对；连上后仍走局域网传应用数据。</string>
  <key>NSBluetoothPeripheralUsageDescription</key>
  <string>用于附近设备发现与配对；连上后仍走局域网传应用数据。</string>
</dict>
</plist>
PLIST

ENTITLEMENTS="$PKG/SepzokDesktop.entitlements"
IDENTITY="$(security find-identity -v -p codesigning 2>/dev/null | awk -F'"' '/Apple Development/{print $2; exit}')"
if [[ -n "$IDENTITY" ]]; then
  echo "package-macos-store: codesign with $IDENTITY (bluetooth entitlement)"
  if [[ -f "$ENTITLEMENTS" ]]; then
    codesign --force --deep --sign "$IDENTITY" --entitlements "$ENTITLEMENTS" "$APP_ROOT" || {
      echo "package-macos-store: codesign failed; package still written for right-click Open" >&2
    }
  else
    codesign --force --deep --sign "$IDENTITY" "$APP_ROOT" || {
      echo "package-macos-store: codesign failed; package still written for right-click Open" >&2
    }
  fi
else
  echo "package-macos-store: no Apple Development identity; unsigned app (right-click Open)"
fi

mkdir -p "$OUT_DIR"
ZIP="$OUT_DIR/Sepzok-Desktop-macos.zip"
rm -f "$ZIP"
(
  cd "$OUT_DIR"
  ditto -c -k --sequesterRsrc --keepParent "${APP_NAME}.app" "Sepzok-Desktop-macos.zip"
)

# Also drop a copy under Downloads for local phone / manual install testing.
cp "$ZIP" "$HOME/Downloads/Sepzok-Desktop-macos.zip"
ls -lh "$ZIP" "$HOME/Downloads/Sepzok-Desktop-macos.zip"
echo "package-macos-store: app=$APP_ROOT"
echo "package-macos-store: zip=$ZIP"
