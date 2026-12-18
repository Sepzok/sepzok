import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { ONDEVICE_MODEL_ROWS } from './catalog.generated.ts'
import {
  ONDEVICE_MODELS,
  assertOnDeviceCatalogSafe,
  downloadUrlsForPackFile,
  getOnDeviceModel,
  isBundledOnDeviceModel,
  isCatalogEntryDownloadReady,
  isChatOnDeviceModel,
  isToolOnlyOnDeviceModel,
  isMinicpmOnDeviceModel,
  isStudioOnDeviceModel,
  llmFileName,
  nCtxForDevice,
  onDeviceLoadGateReason,
  onDeviceLoadNeedMb,
  onDeviceMinicpmOutputCap,
  onDeviceNBatch,
  onDevicePageOutputCap,
  packFiles,
} from './catalog.ts'
import { resolveOnDeviceChatModelId } from './resolveChatModel.ts'
import { isAllowedOnDeviceModelUrl } from './hosts.ts'
import {
  ONDEVICE_MODEL_QWEN35_08B_ID,
  ONDEVICE_MODEL_QWEN35_2B_ID,
  ONDEVICE_MODEL_QWEN35_4B_ID,
  ONDEVICE_MODEL_QWEN35_9B_ID,
  ONDEVICE_MODEL_SMOLLM_135M_ID,
  ONDEVICE_MODEL_MINICPM5_2B_ID,
  isOnDeviceModelId,
} from './ids.ts'

const toolRow = ONDEVICE_MODEL_ROWS.find((row) => row.kind === 'tool')
if (!toolRow || !isOnDeviceModelId(toolRow.id)) {
  throw new Error('tool model is not a catalog id')
}
const toolOnlyModelId = toolRow.id
import { primaryRecommendedModel, recommendOnDeviceModels } from './recommend.ts'
import { catalogModelsHaveDistinctTiers } from './tiers.ts'
describe('on-device model catalog', () => {
  it('requires China HTTPS hosts and sha256 for every pack file', () => {
    assertOnDeviceCatalogSafe()
    assert.equal(ONDEVICE_MODELS.length, 7)
    for (const entry of ONDEVICE_MODELS) {
      assert.ok(isCatalogEntryDownloadReady(entry), entry.id)
      if (entry.skipCnMirror) {
        assert.equal(entry.id, toolOnlyModelId)
        for (const file of packFiles(entry)) {
          const urls = downloadUrlsForPackFile(entry, file)
          assert.deepEqual(urls, [])
        }
        continue
      }
      if (entry.packSource === 'bundled') {
        for (const file of packFiles(entry)) {
          assert.deepEqual(downloadUrlsForPackFile(entry, file), [])
        }
        continue
      }
      for (const file of packFiles(entry)) {
        const urls = downloadUrlsForPackFile(entry, file)
        assert.equal(urls.length, 1, entry.id)
        assert.match(urls[0]!, /modelscope\.cn/)
        assert.equal(file.sha256.length, 64)
        assert.ok(!/huggingface\.co|hf-mirror/i.test(JSON.stringify(urls)))
      }
    }
  })

  it('rejects hosts outside the allowlist', () => {
    assert.equal(
      isAllowedOnDeviceModelUrl(
        'https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct-GGUF/resolve/main/x.gguf',
      ),
      false,
    )
    assert.equal(isAllowedOnDeviceModelUrl('http://www.modelscope.cn/x'), false)
    assert.equal(
      isAllowedOnDeviceModelUrl(
        'https://www.modelscope.cn/models/unsloth/Qwen3.5-0.8B-GGUF/resolve/master/Qwen3.5-0.8B-Q4_K_M.gguf',
      ),
      true,
    )
  })

  it('recommends light Qwen3.5 on ~4GB and hides heavy models', () => {
    const fourGig = recommendOnDeviceModels({ abi: 'arm64-v8a', totalRamMb: 3800 })
    const ids = fourGig.map((m) => m.id)
    assert.ok(ids.includes(ONDEVICE_MODEL_QWEN35_08B_ID))
    assert.ok(ids.includes(ONDEVICE_MODEL_SMOLLM_135M_ID))
    assert.ok(ids.includes(toolOnlyModelId))
    assert.equal(ids.includes(ONDEVICE_MODEL_QWEN35_2B_ID), false)
    assert.equal(ids.includes(ONDEVICE_MODEL_QWEN35_4B_ID), false)
    assert.equal(ids.includes(ONDEVICE_MODEL_QWEN35_9B_ID), false)
    assert.equal(ids.includes(ONDEVICE_MODEL_MINICPM5_2B_ID), false)
    assert.equal(primaryRecommendedModel({ abi: 'arm64-v8a', totalRamMb: 3800 })?.id, ONDEVICE_MODEL_QWEN35_08B_ID)
    assert.equal(primaryRecommendedModel({ abi: 'armeabi-v7a', totalRamMb: 8000 }), undefined)
    assert.equal(
      primaryRecommendedModel({ abi: 'darwin-x64', totalRamMb: 16000 })?.id,
      ONDEVICE_MODEL_QWEN35_08B_ID,
    )
    assert.ok(getOnDeviceModel(ONDEVICE_MODEL_QWEN35_08B_ID))
    assert.equal(nCtxForDevice(3800, ONDEVICE_MODEL_QWEN35_08B_ID), 384)
    assert.equal(
      nCtxForDevice(4000, 'user-slot-abcdef12'),
      nCtxForDevice(4000, ONDEVICE_MODEL_QWEN35_2B_ID),
    )
    assert.equal(
      nCtxForDevice(9000, 'user-slot-abcdef12'),
      nCtxForDevice(9000, ONDEVICE_MODEL_QWEN35_2B_ID),
    )
  })

  it('recommends the test SLM and Needle on ~2.5GB emulator RAM', () => {
    const ids = recommendOnDeviceModels({ abi: 'arm64-v8a', totalRamMb: 2472 }).map((m) => m.id)
    assert.deepEqual(ids, [ONDEVICE_MODEL_SMOLLM_135M_ID, toolOnlyModelId])
    assert.equal(primaryRecommendedModel({ abi: 'arm64-v8a', totalRamMb: 2472 })?.id, ONDEVICE_MODEL_SMOLLM_135M_ID)
    assert.equal(nCtxForDevice(2472, ONDEVICE_MODEL_SMOLLM_135M_ID), 256)
    assert.equal(nCtxForDevice(2472, toolOnlyModelId), 256)
  })

  it('keeps Needle as a downloadable tool pack, not a chat SLM', () => {
    const pack = getOnDeviceModel(toolOnlyModelId)
    assert.ok(pack)
    assert.equal(pack!.packSource, undefined)
    assert.equal(pack!.skipCnMirror, true)
    assert.equal(isBundledOnDeviceModel(toolOnlyModelId), false)
    assert.equal(isChatOnDeviceModel(toolOnlyModelId), false)
    assert.equal(isToolOnlyOnDeviceModel(toolOnlyModelId), true)
    assert.equal(isStudioOnDeviceModel(toolOnlyModelId), false)
    assert.deepEqual(pack!.capabilities, ['tool_use'])
    assert.equal(pack!.capabilityTier, undefined)
    assert.equal(pack!.urls.pocket, '')
    assert.equal(pack!.urls.cnMirror, '')
    assert.equal(
      resolveOnDeviceChatModelId({
        activeModelId: ONDEVICE_MODEL_QWEN35_08B_ID,
        installedModelIds: [toolOnlyModelId, ONDEVICE_MODEL_QWEN35_08B_ID],
        loadedModelId: toolOnlyModelId,
      }),
      ONDEVICE_MODEL_QWEN35_08B_ID,
    )
  })

  it('qwen35 pack exposes llm + mmproj files', () => {
    const pack = getOnDeviceModel(ONDEVICE_MODEL_QWEN35_08B_ID)
    assert.ok(pack)
    assert.equal(pack!.packLayout, 'files')
    assert.equal(packFiles(pack!).length, 2)
    assert.match(llmFileName(pack!), /Qwen3\.5-0\.8B-Q4_K_M\.gguf/)
  })

  it('assigns Fast / Standard / High to the built-in SLMs', () => {
    assert.equal(getOnDeviceModel(ONDEVICE_MODEL_SMOLLM_135M_ID)?.capabilityTier, 'fast')
    assert.equal(getOnDeviceModel(ONDEVICE_MODEL_QWEN35_08B_ID)?.capabilityTier, 'standard')
    assert.equal(getOnDeviceModel(ONDEVICE_MODEL_QWEN35_2B_ID)?.capabilityTier, 'high')
    assert.equal(getOnDeviceModel(ONDEVICE_MODEL_QWEN35_4B_ID)?.capabilityTier, 'high')
    assert.equal(getOnDeviceModel(ONDEVICE_MODEL_QWEN35_9B_ID)?.capabilityTier, 'high')
    assert.equal(catalogModelsHaveDistinctTiers(), true)
  })

  it('marks 4B and 9B as Studio-eligible and recommends them on 16GB', () => {
    const pack = getOnDeviceModel(ONDEVICE_MODEL_QWEN35_4B_ID)
    const nine = getOnDeviceModel(ONDEVICE_MODEL_QWEN35_9B_ID)
    assert.ok(pack)
    assert.ok(nine)
    assert.equal(isStudioOnDeviceModel(ONDEVICE_MODEL_QWEN35_4B_ID), true)
    assert.equal(isStudioOnDeviceModel(ONDEVICE_MODEL_QWEN35_9B_ID), true)
    assert.equal(isStudioOnDeviceModel(ONDEVICE_MODEL_QWEN35_2B_ID), false)
    assert.equal(isStudioOnDeviceModel(ONDEVICE_MODEL_MINICPM5_2B_ID), true)
    assert.equal(isMinicpmOnDeviceModel(ONDEVICE_MODEL_MINICPM5_2B_ID), true)
    assert.ok(pack!.capabilities.includes('llm'))
    assert.ok(pack!.capabilities.includes('tool_use'))
    assert.ok(nine!.capabilities.includes('llm'))
    assert.equal(nCtxForDevice(16000, ONDEVICE_MODEL_QWEN35_4B_ID), 4096)
    assert.equal(nCtxForDevice(10000, ONDEVICE_MODEL_QWEN35_4B_ID), 2048)
    assert.equal(nCtxForDevice(16000, ONDEVICE_MODEL_QWEN35_9B_ID), 2048)
    assert.equal(nCtxForDevice(20000, ONDEVICE_MODEL_QWEN35_9B_ID), 4096)
    assert.equal(onDevicePageOutputCap(4096), 1536)
    assert.equal(onDevicePageOutputCap(2048), 768)
    const ids = recommendOnDeviceModels({ abi: 'arm64-v8a', totalRamMb: 16000 }).map(
      (m) => m.id,
    )
    assert.ok(ids.includes(ONDEVICE_MODEL_QWEN35_4B_ID))
    assert.ok(ids.includes(ONDEVICE_MODEL_QWEN35_9B_ID))
    assert.equal(
      recommendOnDeviceModels({ abi: 'arm64-v8a', totalRamMb: 8000 }).some(
        (m) => m.id === ONDEVICE_MODEL_QWEN35_4B_ID,
      ),
      false,
    )
    assert.ok(
      recommendOnDeviceModels({ abi: 'arm64-v8a', totalRamMb: 10000 }).some(
        (m) => m.id === ONDEVICE_MODEL_QWEN35_9B_ID,
      ),
    )
    assert.equal(
      recommendOnDeviceModels({ abi: 'arm64-v8a', totalRamMb: 8000 }).some(
        (m) => m.id === ONDEVICE_MODEL_QWEN35_9B_ID,
      ),
      false,
    )
  })

  it('reply length comes from the model catalog', () => {
    for (const id of [
      ONDEVICE_MODEL_QWEN35_08B_ID,
      ONDEVICE_MODEL_QWEN35_2B_ID,
      ONDEVICE_MODEL_QWEN35_4B_ID,
      ONDEVICE_MODEL_QWEN35_9B_ID,
      ONDEVICE_MODEL_SMOLLM_135M_ID,
    ]) {
      const row = ONDEVICE_MODEL_ROWS.find((item) => item.id === id)
      assert.equal(row?.replyDefault, 256)
      assert.equal(row?.replyCap, 512)
    }
    const needle = ONDEVICE_MODEL_ROWS.find((item) => item.id === toolOnlyModelId)
    assert.equal(needle?.replyDefault, 64)
    assert.equal(needle?.replyCap, 256)
    const shortContext = ONDEVICE_MODEL_ROWS.find((item) => item.id === ONDEVICE_MODEL_MINICPM5_2B_ID)
    assert.equal(shortContext?.shortContext, true)
    assert.equal(shortContext?.replyDefault, undefined)
    assert.equal(shortContext?.replyCap, undefined)
  })

  it('smollm-135m is a text-only single file for bridge tests', () => {
    const pack = getOnDeviceModel(ONDEVICE_MODEL_SMOLLM_135M_ID)
    assert.ok(pack)
    assert.equal(pack!.packLayout, 'single')
    assert.equal(pack!.inferenceKind, 'text')
    assert.deepEqual(pack!.capabilities, ['slm'])
    assert.equal(packFiles(pack!).length, 1)
    assert.match(llmFileName(pack!), /SmolLM2-135M-Instruct-Q4_K_M\.gguf/)
  })

  it('lists MiniCPM5 2B as a ModelScope-only Studio text pack', () => {
    const pack = getOnDeviceModel(ONDEVICE_MODEL_MINICPM5_2B_ID)
    assert.ok(pack)
    assert.equal(pack!.familyId, 'minicpm5')
    assert.equal(pack!.promptFamily, 'minicpm5_chatml')
    assert.equal(pack!.inferenceKind, 'text')
    assert.equal(pack!.packLayout, 'single')
    assert.deepEqual(pack!.capabilities, ['slm', 'llm', 'tool_use'])
    assert.equal(pack!.urls.pocket, '')
    assert.match(pack!.urls.cnMirror, /modelscope\.cn\/models\/OpenBMB\/MiniCPM5-2B-GGUF/)
    assert.equal(nCtxForDevice(7999, ONDEVICE_MODEL_MINICPM5_2B_ID), 512)
    assert.equal(nCtxForDevice(8000, ONDEVICE_MODEL_MINICPM5_2B_ID), 1024)
    assert.equal(nCtxForDevice(11999, ONDEVICE_MODEL_MINICPM5_2B_ID), 1024)
    assert.equal(nCtxForDevice(12000, ONDEVICE_MODEL_MINICPM5_2B_ID), 4096)
    assert.equal(nCtxForDevice(15141, ONDEVICE_MODEL_MINICPM5_2B_ID), 4096)
    assert.equal(onDeviceMinicpmOutputCap(1024), 512)
    assert.equal(onDeviceMinicpmOutputCap(4096), 2048)
    assert.ok(onDeviceMinicpmOutputCap(1024) < 1024)
    assert.ok(onDeviceMinicpmOutputCap(4096) < 4096)
    assert.ok(
      recommendOnDeviceModels({ abi: 'arm64-v8a', totalRamMb: 8000 }).some(
        (m) => m.id === ONDEVICE_MODEL_MINICPM5_2B_ID,
      ),
    )
    assert.equal(
      recommendOnDeviceModels({ abi: 'arm64-v8a', totalRamMb: 3800 }).some(
        (m) => m.id === ONDEVICE_MODEL_MINICPM5_2B_ID,
      ),
      false,
    )
  })

  it('refuses MiniCPM 2B load on 1536MB and allows SmolLM', () => {
    assert.equal(
      onDeviceLoadGateReason(1536, 800, ONDEVICE_MODEL_MINICPM5_2B_ID),
      'low_ram',
    )
    assert.equal(
      onDeviceLoadGateReason(8000, 400, ONDEVICE_MODEL_MINICPM5_2B_ID),
      'low_avail',
    )
    assert.equal(onDeviceLoadGateReason(8000, 2500, ONDEVICE_MODEL_MINICPM5_2B_ID), null)
    assert.equal(onDeviceLoadGateReason(1536, 400, ONDEVICE_MODEL_SMOLLM_135M_ID), null)
    const smol = getOnDeviceModel(ONDEVICE_MODEL_SMOLLM_135M_ID)!
    assert.ok(onDeviceLoadNeedMb(256, smol.id, smol.sizeBytes) < 400)
    assert.equal(onDeviceNBatch(4096), 512)
    assert.equal(onDeviceNBatch(384), 384)
  })
})
