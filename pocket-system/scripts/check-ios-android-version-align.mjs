#!/usr/bin/env node
/**
 * Fail when iOS pbxproj version drifts from Android tip versionCode/versionName.
 */
import { checkIosAndroidVersionAlign } from './lib/ios-shell-version.mjs'

const r = checkIosAndroidVersionAlign()
if (!r.ok) {
  console.error(r.message)
  process.exit(1)
}
console.log(
  `iOS/Android version aligned: ${r.ios.versionName} (${r.ios.versionCode})`,
)
