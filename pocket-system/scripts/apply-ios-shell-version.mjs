#!/usr/bin/env node
/**
 * Apply MARKETING_VERSION / CURRENT_PROJECT_VERSION (+ Info.plist) for iOS shell.
 *
 *   node scripts/apply-ios-shell-version.mjs <versionName> <versionCode>
 */
import { applyIosShellVersion } from './lib/ios-shell-version.mjs'

const versionName = String(process.argv[2] || '').trim()
const versionCode = Number(process.argv[3] || '')
if (!versionName || !Number.isInteger(versionCode) || versionCode < 1) {
  console.error('Usage: node scripts/apply-ios-shell-version.mjs <versionName> <versionCode>')
  process.exit(2)
}

const r = applyIosShellVersion({ versionName, versionCode })
console.log(`iOS shell version -> ${r.versionName} (${r.versionCode})`)
