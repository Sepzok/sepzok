import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import {
  familyRecordsFromDocs,
  missingEngineRequirements,
  ondeviceModelCatalogErrors,
} from '../../../packages/plugin-tools/generate-ondevice-models.mjs'

const root = join(dirname(fileURLToPath(import.meta.url)), '../../..')

describe('on-device model families come from the plugin manifests', () => {
  it('publishes the reserved gemma id without a downloadable row', () => {
    const generated = readFileSync(join(root, 'src/lib/llm/ondeviceModelIds.generated.ts'), 'utf8')
    const catalog = readFileSync(join(root, 'src/lib/llm/ondevice/catalog.generated.ts'), 'utf8')
    const families = readFileSync(join(root, 'src/lib/llm/ondevice/families.ts'), 'utf8')
    const ids = readFileSync(join(root, 'src/lib/llm/ondevice/ids.ts'), 'utf8')
    assert.match(generated, /id: "gemma3n-vl"/)
    assert.match(generated, /ONDEVICE_MODEL_GEMMA3N_E2B_VL_ID = "gemma3n-e2b-vl"/)
    assert.match(generated, /"needle2"/)
    assert.equal(generated.includes('ONDEVICE_MODEL_NEEDLE2_ID'), false)
    assert.equal(catalog.includes('needle_tools'), false)
    assert.match(catalog, /action_tools/)
    assert.equal(catalog.includes('gemma3n-e2b-vl'), false)
    assert.equal(families.includes('gemma3n-vl'), false)
    assert.equal(ids.includes('gemma3n-e2b-vl'), false)
    assert.equal(ids.includes("'qwen35"), false)
  })

  it('fails the catalog check when a required engine is absent and passes when that engine is present', () => {
    const model = { id: 'ondevice-model-qwen35', requires: ['ondevice-engine-llamacpp'] }
    const engine = { id: 'ondevice-engine-llamacpp', requires: [] as string[] }
    assert.deepEqual(missingEngineRequirements([model, engine]), [])
    assert.deepEqual(missingEngineRequirements([model]), [
      'ondevice-model-qwen35 requires missing engine ondevice-engine-llamacpp',
    ])
    const removed = missingEngineRequirements([
      model,
      { id: 'ondevice-engine-sherpa', requires: [] },
    ])
    assert.deepEqual(removed, [
      'ondevice-model-qwen35 requires missing engine ondevice-engine-llamacpp',
    ])
  })

  it('drops a family when its manifest is removed', () => {
    const docs = [
      { familyId: 'qwen35', titleKey: 'settings.ondevice.family.qwen35', hintKey: 'h', order: 10 },
      { familyId: 'needle', titleKey: 'settings.ondevice.family.needle', hintKey: 'h', order: 15 },
    ]
    assert.deepEqual(
      familyRecordsFromDocs(docs).map((family: { id: string }) => family.id),
      ['qwen35', 'needle'],
    )
    assert.deepEqual(
      familyRecordsFromDocs(docs.filter((doc) => doc.familyId !== 'needle')).map(
        (family: { id: string }) => family.id,
      ),
      ['qwen35'],
    )
    assert.throws(() => familyRecordsFromDocs([...docs, docs[0]]), /duplicate model family qwen35/)
  })

  it('keeps official host flags out of the model manifests', () => {
    const qwen = readFileSync(join(root, 'plugins/ondevice-model-qwen35/models.json'), 'utf8')
    const mini = readFileSync(join(root, 'plugins/ondevice-model-minicpm5/models.json'), 'utf8')
    const catalog = readFileSync(join(root, 'src/lib/llm/ondevice/catalog.generated.ts'), 'utf8')
    assert.equal(qwen.includes('skipPocketHost'), false)
    assert.equal(mini.includes('skipPocketHost'), false)
    const hosted = catalog.slice(catalog.indexOf('id: "qwen35-08b"'), catalog.indexOf('id: "qwen35-2b"'))
    const modelscopeOnly = catalog.slice(catalog.indexOf('id: "minicpm5-2b"'))
    assert.equal(hosted.includes('skipPocketHost'), false)
    assert.match(modelscopeOnly, /skipPocketHost: true/)
  })

  it('accepts the checked-in model plugins and their engines', () => {
    const errors = ondeviceModelCatalogErrors(root).filter(
      (error: string) =>
        error.includes('requires missing engine') || error.includes('drifted from model family'),
    )
    assert.deepEqual(errors, [])
  })
})
