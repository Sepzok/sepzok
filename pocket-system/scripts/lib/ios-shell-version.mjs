/**
 * Apply iOS shell MARKETING / build version. Independent of Android tip —
 * versions need not match 1:1.
 */
import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = dirname(fileURLToPath(import.meta.url))
export const REPO_ROOT = resolve(__dirname, '../..')

export const IOS_PBXPROJ = join(
  REPO_ROOT,
  'apps/ios-shell/Sepzok.xcodeproj/project.pbxproj',
)
export const IOS_INFO_PLISTS = [
  join(REPO_ROOT, 'apps/ios-shell/Sepzok/Info.plist'),
  join(REPO_ROOT, 'apps/ios-shell/SepzokKeyboard/Info.plist'),
]
export const ANDROID_GRADLE = join(
  REPO_ROOT,
  'apps/mobile-shell/android/app/build.gradle.kts',
)

/**
 * @param {string} text
 * @returns {{ versionName: string, versionCode: number } | { ok: false, message: string }}
 */
export function parseIosPbxprojVersion(text) {
  const nameM = String(text || '').match(/MARKETING_VERSION\s*=\s*([^;]+);/)
  const codeM = String(text || '').match(/CURRENT_PROJECT_VERSION\s*=\s*(\d+)\s*;/)
  const versionName = nameM ? String(nameM[1]).trim().replace(/^"|"$/g, '') : ''
  const versionCode = codeM ? Number(codeM[1]) : NaN
  if (!versionName || !Number.isInteger(versionCode) || versionCode < 1) {
    return {
      ok: false,
      message: 'pbxproj 缺少有效 MARKETING_VERSION / CURRENT_PROJECT_VERSION',
    }
  }
  return { versionName, versionCode }
}

/**
 * @param {string} text
 * @returns {{ versionName: string, versionCode: number } | { ok: false, message: string }}
 */
export function parseAndroidGradleVersion(text) {
  const nameM = String(text || '').match(/^\s*versionName\s*=\s*"([^"]+)"/m)
  const codeM = String(text || '').match(/^\s*versionCode\s*=\s*(\d+)/m)
  const versionName = nameM ? nameM[1] : ''
  const versionCode = codeM ? Number(codeM[1]) : NaN
  if (!versionName || !Number.isInteger(versionCode) || versionCode < 1) {
    return {
      ok: false,
      message: 'build.gradle.kts 缺少有效 versionName / versionCode',
    }
  }
  return { versionName, versionCode }
}

/**
 * @param {string} text
 * @param {string} versionName
 * @param {number} versionCode
 */
export function rewriteIosPbxprojVersion(text, versionName, versionCode) {
  const name = String(versionName || '').trim()
  const code = Number(versionCode)
  if (!name || !Number.isInteger(code) || code < 1) {
    throw new Error('rewriteIosPbxprojVersion: invalid version')
  }
  let out = String(text)
  let n1 = 0
  let n2 = 0
  out = out.replace(/CURRENT_PROJECT_VERSION\s*=\s*\d+\s*;/g, () => {
    n1 += 1
    return `CURRENT_PROJECT_VERSION = ${code};`
  })
  out = out.replace(/MARKETING_VERSION\s*=\s*[^;]+;/g, () => {
    n2 += 1
    return `MARKETING_VERSION = ${name};`
  })
  if (n1 < 1 || n2 < 1) {
    throw new Error(
      `rewriteIosPbxprojVersion failed (CURRENT_PROJECT_VERSION=${n1}, MARKETING_VERSION=${n2})`,
    )
  }
  return out
}

/**
 * @param {string} text
 * @param {string} versionName
 * @param {number} versionCode
 */
export function rewriteIosInfoPlistVersion(text, versionName, versionCode) {
  const name = String(versionName || '').trim()
  const code = Number(versionCode)
  if (!name || !Number.isInteger(code) || code < 1) {
    throw new Error('rewriteIosInfoPlistVersion: invalid version')
  }
  let out = String(text)
  const shortRe =
    /(<key>CFBundleShortVersionString<\/key>\s*<string>)[^<]*(<\/string>)/
  const buildRe = /(<key>CFBundleVersion<\/key>\s*<string>)[^<]*(<\/string>)/
  if (!shortRe.test(out) || !buildRe.test(out)) {
    throw new Error('Info.plist missing CFBundleShortVersionString / CFBundleVersion')
  }
  out = out.replace(shortRe, `$1${name}$2`)
  out = out.replace(buildRe, `$1${code}$2`)
  return out
}

/**
 * @param {{
 *   versionName: string,
 *   versionCode: number,
 *   pbxprojPath?: string,
 *   infoPlistPaths?: string[],
 * }} opts
 */
export function applyIosShellVersion(opts) {
  const versionName = String(opts.versionName || '').trim()
  const versionCode = Number(opts.versionCode)
  if (!versionName || !Number.isInteger(versionCode) || versionCode < 1) {
    throw new Error('applyIosShellVersion: invalid version')
  }
  const pbxprojPath = opts.pbxprojPath || IOS_PBXPROJ
  const infoPlistPaths = opts.infoPlistPaths || IOS_INFO_PLISTS
  if (!existsSync(pbxprojPath)) {
    throw new Error(`找不到 ${pbxprojPath}`)
  }
  const pbx = readFileSync(pbxprojPath, 'utf8')
  writeFileSync(
    pbxprojPath,
    rewriteIosPbxprojVersion(pbx, versionName, versionCode),
    'utf8',
  )
  for (const plistPath of infoPlistPaths) {
    if (!existsSync(plistPath)) {
      throw new Error(`找不到 ${plistPath}`)
    }
    const plist = readFileSync(plistPath, 'utf8')
    writeFileSync(
      plistPath,
      rewriteIosInfoPlistVersion(plist, versionName, versionCode),
      'utf8',
    )
  }
  return { versionName, versionCode, pbxprojPath, infoPlistPaths }
}

/**
 * @param {{
 *   gradlePath?: string,
 *   pbxprojPath?: string,
 * }} [opts]
 * @returns {{
 *   ok: true,
 *   android: { versionName: string, versionCode: number },
 *   ios: { versionName: string, versionCode: number },
 * } | { ok: false, message: string }}
 */
export function checkIosAndroidVersionAlign(opts = {}) {
  const gradlePath = opts.gradlePath || ANDROID_GRADLE
  const pbxprojPath = opts.pbxprojPath || IOS_PBXPROJ
  if (!existsSync(gradlePath)) {
    return { ok: false, message: `找不到 ${gradlePath}` }
  }
  if (!existsSync(pbxprojPath)) {
    return { ok: false, message: `找不到 ${pbxprojPath}` }
  }
  const android = parseAndroidGradleVersion(readFileSync(gradlePath, 'utf8'))
  if ('ok' in android && android.ok === false) {
    return { ok: false, message: android.message }
  }
  const ios = parseIosPbxprojVersion(readFileSync(pbxprojPath, 'utf8'))
  if ('ok' in ios && ios.ok === false) {
    return { ok: false, message: ios.message }
  }
  if (
    android.versionCode !== ios.versionCode ||
    android.versionName !== ios.versionName
  ) {
    return {
      ok: false,
      message:
        `iOS 工程版本 ${ios.versionName}（${ios.versionCode}）` +
        `与安卓 ${android.versionName}（${android.versionCode}）不同` +
        `（两端不必一一对应；改 iOS 用 scripts/apply-ios-shell-version.mjs）`,
    }
  }
  return { ok: true, android, ios }
}
