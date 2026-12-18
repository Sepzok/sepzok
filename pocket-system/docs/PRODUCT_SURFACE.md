# Product surface

Sepzok's acceptance surface for product behavior is the Android app in this repository. Desktop development uses `npm run dev:local`. The Android channel files in this tree, and what each one is for, are in [DISTRIBUTION.md](DISTRIBUTION.md).

## Surfaces

| Surface | Role |
| --- | --- |
| Android app ([apps/mobile-shell](../apps/mobile-shell/README.md)) | Acceptance surface. Debug build steps are in that README. |
| Desktop browser | `npm run dev:local`. Development and trial on the machine. |
| iOS project ([apps/ios-shell](../apps/ios-shell/README.md)) | WKWebView host sources in this tree. |
| macOS desktop ([apps/macos-store](../apps/macos-store/README.md)) | Native desktop host sources in this tree. |
| Desktop session host ([apps/dsh-desktop](../apps/dsh-desktop/README.md)) | Session host that sits beside the phone app. |
| On-device gateway ([gateway](../gateway/README.md)) | Android embeds the gateway. Desktop development uses `npm run gateway`. The trust rules are in [gateway/SECURITY.md](../gateway/SECURITY.md). |

`vendor/sepzok-draw` (drawing) ships in this repository as a root package dependency and an ordinary directory, not a git submodule. The voxel engine does not ship in this repository.

Example light apps that are not built into the host package are in [vendor/sepzok-samples](../vendor/sepzok-samples/README.md). Open the `.sepzok.json` file you have. Which host and player channels exist here is in [DISTRIBUTION.md](DISTRIBUTION.md).

## Local use

`npm run dev:local` runs the host with the OpenAI-compatible endpoint you configure. A hosted account is not required for that path. The open channel files leave hosted account, billing, and ads off.

A phone that is not connected to another device can still create, use, and manage light apps. Cross-device behavior is specified in [CAPABILITY_KERNEL.md](CAPABILITY_KERNEL.md).

## Plugins

Host capabilities are plugins. How to add one is in [PLUGIN_AUTHORING.md](PLUGIN_AUTHORING.md). A channel file's `plugins` array is what that build includes.
