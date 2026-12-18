# Sepzok Android app

The Android app is the acceptance surface for product behavior. Channel files and what each one is for are in [docs/DISTRIBUTION.md](../../docs/DISTRIBUTION.md). How the surfaces fit together is in [docs/PRODUCT_SURFACE.md](../../docs/PRODUCT_SURFACE.md).

## Debug build

Requirements: Node.js 22, JDK 21, the Android SDK (`ANDROID_HOME`), and Gradle on `PATH`.

Run these commands from `pocket-system/` inside the cloned repository.

```bash
npm ci
VITE_CHANNEL_ID=android-oss-sideload npm run sync:android
cd apps/mobile-shell/android && gradle :app:assembleDebug
```

The debug APK is `app/build/outputs/apk/*/debug/*.apk` under `apps/mobile-shell/android`.

`sync:android` builds the web app and copies it into the Android assets. Run it again after web changes. Debug builds use the debug keystore.

Release signing and store submission are outside this repository.
