import { readAppSource } from '../../../scripts/lib/read-app-source.mjs'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const root = join(here, '../../..')

function read(rel: string): string {
  return readFileSync(join(root, rel), 'utf8')
}

describe('player capability waves', () => {
  it('does not copy GGUF weights when the official library is trusted', () => {
    const share = read(
      'plugins/ondevice-base/android/src/main/kotlin/app/sepzok/runtime/ondevice/OnDeviceShareImport.kt',
    )
    const llm = share.slice(
      share.indexOf('fun tryImportLlm'),
      share.indexOf('fun tryOpenLlmWeight'),
    )
    assert.match(llm, /tryOpenLlmWeight/)
    assert.doesNotMatch(llm, /installInto/)
    assert.match(share, /OnDeviceHostTrust\.resolveTrustedHost/)
    const core = read(
      'plugins/ondevice-engine-llamacpp/android/src/main/kotlin/app/sepzok/runtime/llm/LlmOnDeviceCore.kt',
    )
    assert.match(core, /tryOpenLlmWeight/)
    assert.match(core, /attached\?\.fdPath/)
  })

  it('does not mount a login template', () => {
    const app = readAppSource(root)
    const run = read('src/views/RunView.tsx')
    assert.doesNotMatch(app, /PlayerCloudLoginGate/)
    assert.doesNotMatch(run, /openPlayerCloudAccount/)
    assert.doesNotMatch(run, /isPlayerCloudBuild/)
  })

  it('builds one local template and refuses account packs on every region', () => {
    const vite = read('vite.config.ts')
    const embed = read('scripts/embed-player-template.sh')
    const store = read(
      'plugins/pack-apk/android/src/main/kotlin/app/sepzok/plugin/pack/PlayerTemplateStore.kt',
    )
    const gradle = read('apps/mobile-shell/android/app/build.gradle.kts')
    const desktop = read('scripts/lib/desktop-pack-apk-host.mjs')
    assert.doesNotMatch(vite, /android-player-cloud/)
    assert.doesNotMatch(vite, /VITE_PLAYER_CLOUD/)
    assert.match(embed, /:player-template:assembleRelease/)
    assert.match(embed, /player-template-release\.apk/)
    assert.match(embed, /VITE_CHANNEL_ID=android-player-oss-x-sideload/)
    assert.doesNotMatch(embed, /VITE_CHANNEL_ID=android-oss-sideload/)
    assert.doesNotMatch(embed, /DEST_CLOUD/)
    assert.match(gradle, /PLAYER_ALERT_ACTION/)
    assert.doesNotMatch(gradle, /PLAYER_TEMPLATE_MANIFEST_URL/)
    const templateGradle = read('apps/mobile-shell/android/player-template/build.gradle.kts')
    assert.match(templateGradle, /playerRuntimeText/)
    assert.ok(templateGradle.includes('HANDOVER_PAIRINGS", "\\"\\""'))
    const syncPath = join(root, 'scripts/sync-mobile-shell-assets.sh')
    if (existsSync(syncPath)) {
      const sync = readFileSync(syncPath, 'utf8')
      assert.doesNotMatch(sync, /player-cloud/)
      assert.match(sync, /bundled\.app\.json/)
      const syncBody = sync.replace(
        'rm -f "$ASSETS/player/bundled.sepzok.json"\n',
        '',
      )
      assert.doesNotMatch(syncBody, /bundled\.sepzok\.json/)
    }
    const asmRoot = process.env.SEPZOK_ASSEMBLY_ROOT?.trim()
    const releasePath = asmRoot
      ? join(asmRoot, 'private/scripts/release-mobile-shell-local.sh')
      : ''
    if (releasePath && existsSync(releasePath)) {
      const release = readFileSync(releasePath, 'utf8')
      assert.match(release, /:player-template:assembleRelease/)
      assert.doesNotMatch(release, /assemblePlayerRelease/)
      assert.doesNotMatch(release, /upload-player-templates-hosting/)
    }
    const ciPath = join(root, '.github/workflows/android-mobile-shell.yml')
    if (existsSync(ciPath)) {
      assert.doesNotMatch(readFileSync(ciPath, 'utf8'), /assemblePlayerRelease/)
    }
    assert.match(desktop, /不能打包需要账号的应用/)
    assert.doesNotMatch(desktop, /player-template-cloud/)
    assert.match(store, /不能打包需要账号的应用/)
    assert.doesNotMatch(store, /Kind\.CLOUD/)
    assert.doesNotMatch(store, /PLAYER_TEMPLATE_MANIFEST_URL/)
  })
})
