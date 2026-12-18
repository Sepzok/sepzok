import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import { OFFICIAL_APP_UPDATE_MANIFEST_URL } from '../cloud/officialEndpoints.ts'

const ROOT = join(fileURLToPath(new URL('.', import.meta.url)), '../../..')
const ANDROID = join(ROOT, 'apps/mobile-shell/android/app')
const GRADLE = readFileSync(join(ANDROID, 'build.gradle.kts'), 'utf8')

describe('on-device share provider wiring', () => {
  it('declares store, full, and dev flavors with distinct applicationIds', () => {
    assert.match(GRADLE, /create\("store"\)/)
    assert.match(GRADLE, /applicationId = applicationIdFor\("store"\)/)
    assert.match(GRADLE, /fun applicationIdFor/)
    assert.match(GRADLE, /distribution has no applicationId/)
    assert.doesNotMatch(GRADLE, /return "com\.sepzok\.lite"/)
    assert.match(GRADLE, /PLAY_STORE", "true"/)
    assert.match(GRADLE, /create\("full"\)/)
    assert.match(GRADLE, /create\("dev"\)/)
    const bannedLoad = (tail: string) => new RegExp(`fun load${['Ship', tail].join('')}`)
    assert.doesNotMatch(GRADLE, bannedLoad('pingPackage'))
    assert.doesNotMatch(GRADLE, bannedLoad('pingProfile'))
    assert.doesNotMatch(GRADLE, new RegExp(['shipping', 'package\\.json'].join('-')))
    assert.doesNotMatch(GRADLE, new RegExp(['shipping', 'profiles/catalog\\.json'].join('-')))
    assert.match(GRADLE, /pocketChannelBuild/)
    const fullBlock = GRADLE.slice(
      GRADLE.indexOf('create("full")'),
      GRADLE.indexOf('create("store")'),
    )
    assert.match(fullBlock, /applicationId = applicationIdFor\("full"\)/)
    assert.match(GRADLE, /EDITION_CAPS_JSON/)
    assert.doesNotMatch(fullBlock, /applicationId = "com\.sepzok\.app\./)
    assert.match(GRADLE, /defaultConfig \{[\s\S]*?applicationId = applicationIdFor\("full"\)/)
    assert.doesNotMatch(GRADLE, /applicationId = "app\.zaoget\.runtime\.geek"/)
    assert.doesNotMatch(GRADLE, /applicationId = "app\.zaoget\.runtime\.store"/)
    assert.match(GRADLE, /compileSdk = 36/)
    assert.match(GRADLE, /targetSdk = 36/)
    assert.match(GRADLE, /check-apk-elf-16kb\.sh/)
    assert.match(GRADLE, /archiveGuards/)
    assert.match(GRADLE, /namespace = "app\.sepzok\.runtime"/)
  })

  it('ships an empty update manifest until the shelf plugin is installed', () => {
    const endpoints = readFileSync(join(ROOT, 'src/lib/cloud/officialEndpoints.ts'), 'utf8')
    assert.match(endpoints, /officialEndpointsAbsent/)
    assert.doesNotMatch(endpoints, /\/zaoget-update\/latest\.json/)
    assert.equal(OFFICIAL_APP_UPDATE_MANIFEST_URL, '')
  })

  it('names launchers per build: overseas store uses the product name, domestic store shares it, preview is marked', () => {
    const intl = readFileSync(join(ANDROID, 'src/storeIntl/res/values/strings.xml'), 'utf8')
    const intlEn = readFileSync(join(ANDROID, 'src/storeIntl/res/values-en/strings.xml'), 'utf8')
    const plate = readFileSync(
      join(ANDROID, 'src/store/res/drawable/ic_launcher_background.xml'),
      'utf8',
    )
    const mainName = readFileSync(join(ANDROID, 'src/main/res/values/strings.xml'), 'utf8')
    const preview = readFileSync(join(ANDROID, 'src/dev/res/values/strings.xml'), 'utf8')
    const previewEn = readFileSync(join(ANDROID, 'src/dev/res/values-en/strings.xml'), 'utf8')
    assert.match(intl, />随造</)
    assert.doesNotMatch(intl, /轻便版/)
    assert.match(intlEn, />Sepzok</)
    assert.doesNotMatch(intlEn, /Lite/)
    assert.match(plate, /#EFF6FF/)
    assert.match(mainName, />随造</)
    assert.doesNotMatch(mainName, /轻便版/)
    assert.match(preview, />随造 预览</)
    assert.match(previewEn, />Sepzok Preview</)
    // The domestic store package must not carry its own label files.
    assert.equal(existsSync(join(ANDROID, 'src/store/res/values/strings.xml')), false)
    assert.equal(existsSync(join(ANDROID, 'src/store/res/values-en/strings.xml')), false)
  })

  it('store manifest does not declare the input method', () => {
    const store = readFileSync(join(ANDROID, 'src/store/AndroidManifest.xml'), 'utf8')
    assert.doesNotMatch(store, /REQUEST_INSTALL_PACKAGES|SCHEDULE_EXACT_ALARM/)
    assert.doesNotMatch(store, /PocketDictationIme|SpeechImePermissionActivity/)
    assert.doesNotMatch(store, /READ_MEDIA_IMAGES|READ_MEDIA_VIDEO|READ_EXTERNAL_STORAGE/)
    assert.doesNotMatch(store, /ACTIVITY_RECOGNITION/)
    assert.doesNotMatch(store, /ACCESS_(?:COARSE|FINE)_LOCATION/)
    assert.doesNotMatch(store, /USE_FULL_SCREEN_INTENT|CallAlertActivity|RECEIVE_BOOT_COMPLETED/)
    assert.doesNotMatch(store, /usesCleartextTraffic|network_security_config/)
  })

  it('VIEW claims pocket suffixes for octet-stream, not every binary', () => {
    const main = readFileSync(join(ANDROID, 'src/main/AndroidManifest.xml'), 'utf8')
    const plugin = readFileSync(
      join(ROOT, 'plugins/file-import-android/android/src/main/AndroidManifest.xml'),
      'utf8',
    )
    const viewFilters = (xml: string) =>
      (xml.match(/<intent-filter\b[\s\S]*?<\/intent-filter>/g) ?? []).filter((block: string) =>
        block.includes('android.intent.action.VIEW'),
      )
    assert.doesNotMatch(main, /application\/octet-stream/)
    const viewBlocks = viewFilters(plugin)
    const binary = viewBlocks.filter((block) => block.includes('application/octet-stream'))
    assert.ok(binary.length > 0)
    for (const block of binary) assert.match(block, /android:pathPattern="\.\*\\\\\.sepzok\.json"/)
    assert.ok(
      viewBlocks.every((b) => !b.includes('application/octet-stream') || b.includes('pathPattern')),
      'VIEW must not claim all octet-stream',
    )
  })

  it('registers the weight-library share provider only on the open-source host', () => {
    const full = readFileSync(join(ANDROID, 'src/full/AndroidManifest.xml'), 'utf8')
    const oss = readFileSync(join(ANDROID, 'src/ossShare/AndroidManifest.xml'), 'utf8')
    const gradle = readFileSync(join(ANDROID, 'build.gradle.kts'), 'utf8')
    const main = readFileSync(join(ANDROID, 'src/main/AndroidManifest.xml'), 'utf8')
    const dev = readFileSync(join(ANDROID, 'src/dev/AndroidManifest.xml'), 'utf8')
    const player = readFileSync(join(ANDROID, 'src/player/AndroidManifest.xml'), 'utf8')
    assert.doesNotMatch(full, /OnDeviceShareProvider/)
    assert.doesNotMatch(dev, /OnDeviceShareProvider/)
    assert.match(full, /HandoverProvider/)
    assert.match(full, /\$\{applicationId\}\.handover/)
    assert.match(oss, /OnDeviceShareProvider/)
    assert.match(oss, /\$\{applicationId\}\.ondevice\.host/)
    assert.doesNotMatch(gradle, /pocketOpenExperimental\(\)/)
    const channelBuild = JSON.parse(
      readFileSync(join(ROOT, 'apps/mobile-shell/android/generated/channel-build-oss-x.json'), 'utf8'),
    )
    assert.equal(
      channelBuild.distributions.full.fullManifest,
      'src/ossShare/AndroidManifest.xml',
    )
    assert.equal(
      channelBuild.distributions.dev.devShareManifest,
      'src/ossShare/AndroidManifest.xml',
    )
    assert.match(gradle, /devShareManifest/)
    assert.doesNotMatch(main, /OnDeviceShareProvider/)
    assert.doesNotMatch(player, /OnDeviceShareProvider/)
    assert.doesNotMatch(player, /HandoverProvider/)
    assert.match(player, /com\.sepzok\.app\.oss\.x\.ondevice\.host/)
    assert.match(player, /com\.sepzok\.app\.oss\.x\.dev\.ondevice\.host/)
    assert.doesNotMatch(player, /com\.sepzok\.app\.ondevice\.host/)
    assert.doesNotMatch(player, /app\.zaoget\.runtime\.ondevice\.host/)
  })

  it('keeps LlmDownloadService on the player flavor', () => {
    const player = readFileSync(join(ANDROID, 'src/player/AndroidManifest.xml'), 'utf8')
    assert.doesNotMatch(
      player,
      /LlmDownloadService[\s\S]*tools:node="remove"/,
    )
  })
})
