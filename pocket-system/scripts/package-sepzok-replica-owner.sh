#!/usr/bin/env bash
# Build SepzokReplicaOwner.app — thin BLE-capable host for Vite / DSH / macos-store headless.
# Same Bluetooth plist + entitlements as Sepzok Desktop; binary is SepzokStoreHeadless.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
PKG="$ROOT/apps/macos-store"
OUT_DIR="${POCKET_MACOS_PACKAGE_OUT:-$ROOT/dist-macos}"
APP_NAME="SepzokReplicaOwner"
BUNDLE_ID="com.sepzok.replica-owner"
export DEVELOPER_DIR="${DEVELOPER_DIR:-/Applications/Xcode.app/Contents/Developer}"
if [[ ! -d "$DEVELOPER_DIR" ]]; then
  echo "package-sepzok-replica-owner: need Xcode at $DEVELOPER_DIR" >&2
  exit 1
fi

swift_x() {
  xcrun --sdk macosx swift "$@"
}

echo "package-sepzok-replica-owner: swift build -c release SepzokStoreHeadless …"
cd "$PKG"
rm -rf .build/release/SepzokStoreHeadless \
  .build/arm64-apple-macosx/release/SepzokStoreHeadless \
  .build/x86_64-apple-macosx/release/SepzokStoreHeadless 2>/dev/null || true
swift_x build -c release --product SepzokStoreHeadless

BIN=""
for candidate in \
  "$PKG/.build/release/SepzokStoreHeadless" \
  "$PKG/.build/arm64-apple-macosx/release/SepzokStoreHeadless" \
  "$PKG/.build/x86_64-apple-macosx/release/SepzokStoreHeadless"
do
  if [[ -x "$candidate" ]]; then
    BIN="$candidate"
    break
  fi
done
if [[ -z "$BIN" ]]; then
  echo "package-sepzok-replica-owner: SepzokStoreHeadless binary missing after release build" >&2
  find "$PKG/.build" -name SepzokStoreHeadless -type f 2>/dev/null | head
  exit 1
fi

APP_ROOT="$OUT_DIR/${APP_NAME}.app"
rm -rf "$APP_ROOT"
mkdir -p "$APP_ROOT/Contents/MacOS" "$APP_ROOT/Contents/Resources"

# Mach-O must be CFBundleExecutable — a shell wrapper + exec drops bundle Info.plist
# (Bluetooth usage strings / entitlement association).
cp "$BIN" "$APP_ROOT/Contents/MacOS/SepzokReplicaOwner"
chmod +x "$APP_ROOT/Contents/MacOS/SepzokReplicaOwner"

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
  <string>SepzokReplicaOwner</string>
  <key>CFBundlePackageType</key>
  <string>APPL</string>
  <key>LSMinimumSystemVersion</key>
  <string>13.0</string>
  <key>LSUIElement</key>
  <true/>
  <key>NSHighResolutionCapable</key>
  <true/>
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
  echo "package-sepzok-replica-owner: codesign with $IDENTITY (bluetooth entitlement)"
  if [[ -f "$ENTITLEMENTS" ]]; then
    codesign --force --deep --sign "$IDENTITY" --entitlements "$ENTITLEMENTS" "$APP_ROOT" || {
      echo "package-sepzok-replica-owner: codesign failed; trying ad-hoc" >&2
      codesign --force --deep --sign - --entitlements "$ENTITLEMENTS" "$APP_ROOT" || true
    }
  else
    codesign --force --deep --sign "$IDENTITY" "$APP_ROOT" || true
  fi
elif [[ -f "$ENTITLEMENTS" ]]; then
  echo "package-sepzok-replica-owner: ad-hoc codesign with entitlements"
  codesign --force --deep --sign - --entitlements "$ENTITLEMENTS" "$APP_ROOT" || {
    echo "package-sepzok-replica-owner: ad-hoc codesign failed; app still written" >&2
  }
else
  echo "package-sepzok-replica-owner: no entitlements file; unsigned app"
fi

mkdir -p "$OUT_DIR"
echo "package-sepzok-replica-owner: app=$APP_ROOT"
ls -lh "$APP_ROOT/Contents/MacOS/SepzokReplicaOwner"
