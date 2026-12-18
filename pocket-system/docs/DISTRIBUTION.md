# Distribution channels

This snapshot ships the Android channel files in `channels/`. Each file names one open channel: its application id (when it has one), the plugins it includes, and which capabilities are on. The in-app update URL in each of these files is empty. Example light apps that are not built into the host package live in [vendor/sepzok-samples](../vendor/sepzok-samples/README.md); open a `.sepzok.json` file with Sepzok.

## android-oss-sideload

Open sideload host. Application id `com.sepzok.app.oss`.

This is the small open host: bring-your-own-key model access, the device bridge, speech capture, motion and orientation, and host permissions. On-device model engines, the draw module, packing a standalone app, a hosted account, billing, and ads are off. Legal text is English. The debug build in [apps/mobile-shell/README.md](../apps/mobile-shell/README.md) uses `VITE_CHANNEL_ID=android-oss-sideload`.

## android-oss-x-sideload

Extended open sideload host. Application id `com.sepzok.app.oss.x`.

This channel includes the android-oss-sideload host features and adds on-device engines (language model, image, speech, detection, and scene runtime), the draw module, creation tools for images, video, 3D, and game assets, asset packs, an input method, location, wider gallery read, alarms, fullscreen alerts, step count, and packing a standalone app. The player template is embedded for that pack step. Cleartext HTTP is on so local-network features can use `ws://`. A hosted account, billing, and ads stay off.

## android-player-oss-x-sideload

Player runtime for the extended open feature set. The channel file sets no application id.

This build boots an exported app and can import a package shared onto the device. On-device engines are on. Host chrome such as bring-your-own-key settings is off. It is the player used with the extended host, not a second store listing.

## android-oss-release

Preview install of the android-oss-sideload feature set. Application id `com.sepzok.app.oss.dev`.

The id differs from `com.sepzok.app.oss`, so the preview build installs beside the sideload host. Capabilities match android-oss-sideload. The launcher uses a distinct color map.

## android-oss-x-release

Preview install of the android-oss-x-sideload feature set. Application id `com.sepzok.app.oss.x.dev`.

Capabilities match android-oss-x-sideload, including the embedded player template path for packing an app. The launcher uses a distinct color map so it is easy to tell from the sideload build.
