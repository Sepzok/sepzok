import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const plugin = join(here, '..')
const root = join(plugin, '../..')

describe('laya pack catalog lives with the engine plugin', () => {
  it('keeps the generated list in the plugin and out of the kernel', () => {
    assert.equal(existsSync(join(root, 'src/lib/laya')), false)
    assert.equal(existsSync(join(plugin, 'web/packs.generated.ts')), true)
    const unit = readFileSync(join(plugin, 'web/host-units/decision-ondevice-ort.ts'), 'utf8')
    assert.equal(unit.includes('src/lib/laya'), false)
    assert.match(unit, /from '\.\.\/packs\.generated\.ts'/)
    const json = JSON.parse(readFileSync(join(plugin, 'laya-packs.json'), 'utf8')) as {
      packs: { files: { sha256: string }[]; minTotalRamMb: number }[]
    }
    const sha = json.packs[0]?.files[0]?.sha256
    assert.equal(typeof sha, 'string')
    assert.equal(readFileSync(join(plugin, 'web/engine.ts'), 'utf8').includes(sha!), false)
    assert.equal(readFileSync(join(plugin, 'web/packs.generated.ts'), 'utf8').includes(sha!), true)
    assert.equal(json.packs[0]?.minTotalRamMb, 4500)
    assert.equal(unit.includes('4500'), false)
    const kernelRows = readFileSync(
      join(root, 'src/lib/capability/modules/pluginCapabilityRows.bundle-kernel.generated.ts'),
      'utf8',
    )
    assert.equal(kernelRows.includes('ondevice-engine-laya'), false)
    const assembled = readFileSync(
      join(root, 'src/lib/capability/modules/pluginCapabilityRows.assembled.ts'),
      'utf8',
    )
    assert.equal(assembled.includes('plugins/ondevice-engine-laya/web/capability-modules.ts'), true)
  })

  it('keeps the native systemOne contract on the plugin sources', () => {
    const core = readFileSync(
      join(plugin, 'android/src/main/kotlin/app/sepzok/runtime/laya/LayaOnDeviceCore.kt'),
      'utf8',
    )
    const manifest = readFileSync(
      join(plugin, 'android/src/main/kotlin/app/sepzok/runtime/laya/LayaPackManifest.kt'),
      'utf8',
    )
    assert.match(core, /systemOne/)
    assert.match(core, /marker_pos/)
    assert.match(core, /marker_mask/)
    assert.match(core, /qtype/)
    assert.doesNotMatch(core, /huggingface\.co/)
    assert.match(manifest, /MIN_TOTAL_RAM_MB = LayaPackManifestGenerated\.MIN_TOTAL_RAM_MB/)
  })
})
