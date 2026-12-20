# Sepzok host · 随造宿主

[Setup and web download](../README.md) · [中文上手](../README.zh-CN.md) · [Security](../SECURITY.md) · [Contributing](../CONTRIBUTING.md)

Run the commands below in `pocket-system/` after cloning the complete repository. Use Node.js 22. The sibling channel lock refers to the Git tree of `sepzok-plugins/`. For separate external repositories, the lock continues to use their commit IDs.

## Records and attachments

[English guide](docs/records.md) · [中文指南](docs/records.zh-CN.md) · [Notebook example](examples/notes.sepzok.json)

Run `npm run test:records` after `npm ci`. For the IndexedDB integration test, install Google Chrome and run `npm ci --prefix e2e` followed by `node --test e2e/indexed-db-vfs.test.mjs`. Run `npm run build:oss-x` for a static site in `dist/`. Serve that directory over HTTP on loopback. The static and development builds use different storage backends.

## Android debug build

The Android app is the primary delivery surface; the desktop browser is for
development and trial.

Prerequisites: Node 22, JDK 21 (set `JAVA_HOME`), the Android SDK (`ANDROID_HOME`), and a local
Gradle.

```bash
npm ci
VITE_CHANNEL_ID=android-oss-sideload npm run sync:android
cd apps/mobile-shell/android
gradle :app:assembleDebug
# APKs: app/build/outputs/apk/*/debug/
```

`sync:android` writes the generated module configuration, builds the web app and
copies it into the Android assets, so run it again after web changes.

Debug builds use the debug keystore. Release signing and store submission are
outside this repository. Details: [apps/mobile-shell/README.md](apps/mobile-shell/README.md).

### Optional player template

The plugin checkout does not bundle a prebuilt APK. To check the player
template separately after the Android sync above, run from
`apps/mobile-shell/android` with the same toolchain:

```bash
VITE_CHANNEL_ID=android-player-oss-x-sideload gradle -Ppocket.channelBuild=generated/channel-build-oss-x.json :player-template:assembleDebug
```

The task checks the built APK for publisher references. The debug APK stays
under `player-template/build/outputs/apk/debug/`. For the offline keyboard
dictionary, see [input versions and license notices](LICENSES.md#offline-keyboard-dictionary).

## Checks

After installing dependencies in the host, install the test dependencies
with `npm ci --prefix e2e`. Run the following from the host directory.

```bash
npx tsc -b
npm run plugin:manifests
npm run plugin:check
npm run plugin:test
npm run check:kernel-boot
npm run agent:test
npm run lint
```

Browser tests are described in [docs/WEB_E2E.md](docs/WEB_E2E.md).

## Repository map

| Path | What lives there |
| --- | --- |
| `src/` | Web host: library, Studio agent harness, settings, capability kernel |
| `plugins/` | Host capability plugins (one directory each, with `plugin.json`) |
| `packages/plugin-tools/` | Plugin generator, contract checks and guards |
| `apps/mobile-shell/` | Android app (Kotlin, WebView host, native bridge) |
| `apps/ios-shell/` | iOS development build |
| `gateway/` | Invoke gateway contract and the desktop development implementation |
| `docs/` | Architecture and contracts, e.g. [capability kernel](docs/CAPABILITY_KERNEL.md), [plugin authoring](docs/PLUGIN_AUTHORING.md), [product surface](docs/PRODUCT_SURFACE.md) |
| `vendor/` | First-party asset and world packages, plus on-device engine mount points |
| `e2e/` | Playwright tests ([docs/WEB_E2E.md](docs/WEB_E2E.md)) |

## Offline assets and examples

Eight core asset modules work locally. To install optional asset packs before
building or reconstruct the standalone examples from shared files, follow
[Offline assets and optional plugins](docs/asset-kits.md).

## How apps are installed

On supported installed channels, apps ship inside the build, or are opened from a file (`.sepzok.json`), the
clipboard, or a nearby device on the same network. Packages opened from a file
come from an unverified source and run in a sandbox with no access to host
settings or to other apps. Installing from a link or a remote fetch is not
supported. See [docs/THREAT_MODEL.md](docs/THREAT_MODEL.md).

## Business API gateway

Credentials for business APIs live in the on-device gateway, not in apps or
exported packages. The contract is in [gateway/SECURITY.md](gateway/SECURITY.md)
and [gateway/README.md](gateway/README.md). On desktop, `npm run gateway`
starts a loopback implementation for development.

## Tech stack

Vite, React, TypeScript, IndexedDB, Kotlin (Android), Playwright.

## Build dependencies

Workbox Build uses `globSync` to collect the files cached for offline use. The npm override pins glob 14.0.7 for Workbox Build until its declared range includes a patched version. When updating Workbox, compare the generated service worker’s precache list with the built site and verify an offline reload before removing the override.
