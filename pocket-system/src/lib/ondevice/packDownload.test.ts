import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, it } from 'node:test'
import { WEBGL_CORE_ONDEVICE_PACK_ID } from '../assetKits/webglCorePack.ts'
import { IMAGE_ONDEVICE_FAST_ID } from '../image/ondevice/ids.ts'
import { IMAGE_ENGINE_PACK_ID } from '../image/ondevice/engine.ts'
import { ONDEVICE_MODEL_ROWS } from '../llm/ondevice/catalog.generated.ts'
import { ONDEVICE_MODEL_QWEN35_08B_ID } from '../llm/ondevice/ids.ts'
import { LLM_ENGINE_PACK_ID } from '../llm/ondevice/engine.ts'
import { nativeLlmEnginePack } from '../llm/ondevice/nativeEngines.ts'

const NEEDLE_ENGINE_PACK_ID = 'needle-engine-ondevice'
import { EMOTION_ENGINE_PACK_ID } from '../../../plugins/ondevice-engine-sherpa/web/ondevice/emotionEngine.ts'
import { SPEECH_ENGINE_PACK_ID } from '../../../plugins/ondevice-engine-sherpa/web/ondevice/engine.ts'
import {
  SPEECH_ASR_ONDEVICE_ZH_ID,
  SPEECH_TTS_ONDEVICE_INSTRUCT_ID,
} from '../speech/ondevice/ids.ts'
import {
  expandOnDeviceCancelIds,
  expandOnDeviceDownloadIds,
  isOnDeviceEnginePackId,
  onDevicePackDependencies,
  resolveOnDevicePackKind,
} from './packDownload.ts'

const toolOnlyModelId = ONDEVICE_MODEL_ROWS.find((row) => row.kind === 'tool')!.id
const here = dirname(fileURLToPath(import.meta.url))
const MULTILINGUAL_PACK_ID = (
  JSON.parse(readFileSync(join(here, '../../../plugins/ondevice-engine-laya/laya-packs.json'), 'utf8')) as {
    packs: { id: string }[]
  }
).packs[0]!.id
const root = join(here, '../../..')
const android = join(root, 'apps/mobile-shell/android/app/src/main/java/app/sepzok/runtime')

function readKotlin(rel: string): string {
  if (rel.startsWith('ondevice/')) {
    return readFileSync(
      join(root, 'plugins/ondevice-base/android/src/main/kotlin/app/sepzok/runtime', rel),
      'utf8',
    )
  }
  if (rel === 'ocr/OcrOnDeviceCore.kt') {
    return readFileSync(
      join(
        root,
        'plugins/ondevice-engine-ort/android/src/main/kotlin/app/sepzok/runtime/ocr/OcrOnDeviceCore.kt',
      ),
      'utf8',
    )
  }
  if (rel === 'ocr/OcrEngineLoader.kt') {
    return readFileSync(
      join(
        root,
        'plugins/ondevice-engine-ort/android/src/main/kotlin/app/sepzok/runtime/ocr/OcrEngineLoader.kt',
      ),
      'utf8',
    )
  }
  if (rel === 'image/ImageOnDeviceCore.kt') {
    return readFileSync(
      join(
        root,
        'plugins/ondevice-engine-sdcpp/android/src/main/kotlin/app/sepzok/runtime/image/ImageOnDeviceCore.kt',
      ),
      'utf8',
    )
  }
  if (rel === 'image/ImageEngineLoader.kt') {
    return readFileSync(
      join(
        root,
        'plugins/ondevice-engine-sdcpp/android/src/main/kotlin/app/sepzok/runtime/image/ImageEngineLoader.kt',
      ),
      'utf8',
    )
  }
  if (rel === 'speech/SpeechEngineLoader.kt') {
    return readFileSync(
      join(
        root,
        'plugins/ondevice-engine-sherpa/android/src/main/kotlin/app/sepzok/runtime/speech/SpeechEngineLoader.kt',
      ),
      'utf8',
    )
  }
  if (rel === 'llm/LlmOnDeviceCore.kt') {
    return readFileSync(
      join(
        root,
        'plugins/ondevice-engine-llamacpp/android/src/main/kotlin/app/sepzok/runtime/llm/LlmOnDeviceCore.kt',
      ),
      'utf8',
    )
  }
  if (rel === 'speech/SpeechOnDeviceCore.kt') {
    return readFileSync(
      join(
        root,
        'plugins/ondevice-engine-sherpa/android/src/main/kotlin/app/sepzok/runtime/speech/SpeechOnDeviceCore.kt',
      ),
      'utf8',
    )
  }
  if (rel === 'llm/LlmEngineLoader.kt') {
    return readFileSync(
      join(
        root,
        'plugins/ondevice-engine-llamacpp/android/src/main/kotlin/app/sepzok/runtime/llm/LlmEngineLoader.kt',
      ),
      'utf8',
    )
  }
  if (rel === 'llm/NeedleEngineLoader.kt') {
    return readFileSync(
      join(
        root,
        'plugins/ondevice-engine-needle/android/src/main/kotlin/app/sepzok/runtime/llm/NeedleEngineLoader.kt',
      ),
      'utf8',
    )
  }
  if (rel.startsWith('assetkit/')) {
    const name = rel.slice('assetkit/'.length)
    return readFileSync(
      join(
        root,
        'plugins/asset-library/android/src/main/kotlin/app/sepzok/plugin/assetlibrary',
        name,
      ),
      'utf8',
    )
  }
  return readFileSync(join(android, rel), 'utf8')
}

describe('on-device pack download helper', () => {
  it('routes pack ids to the existing speech / image / llm RPCs', () => {
    assert.equal(resolveOnDevicePackKind(SPEECH_ENGINE_PACK_ID), 'speech-engine')
    assert.equal(resolveOnDevicePackKind(IMAGE_ENGINE_PACK_ID), 'image-engine')
    assert.equal(resolveOnDevicePackKind(LLM_ENGINE_PACK_ID), 'llm-engine')
    assert.equal(resolveOnDevicePackKind(NEEDLE_ENGINE_PACK_ID), 'llm-engine')
    assert.equal(nativeLlmEnginePack(NEEDLE_ENGINE_PACK_ID)?.modelRole, 'tool')
    assert.equal(resolveOnDevicePackKind(EMOTION_ENGINE_PACK_ID), 'emotion')
    assert.equal(resolveOnDevicePackKind(SPEECH_ASR_ONDEVICE_ZH_ID), 'speech')
    assert.equal(resolveOnDevicePackKind(IMAGE_ONDEVICE_FAST_ID), 'image')
    assert.equal(resolveOnDevicePackKind('ocr-engine-ondevice'), 'ocr-engine')
    assert.equal(resolveOnDevicePackKind('ocr-ondevice-zh'), 'ocr')
    assert.equal(resolveOnDevicePackKind('detect-ondevice-face'), 'detect')
    assert.equal(resolveOnDevicePackKind('detect-ondevice-object'), 'detect')
    assert.equal(resolveOnDevicePackKind(MULTILINGUAL_PACK_ID), 'decision')
    assert.equal(resolveOnDevicePackKind(ONDEVICE_MODEL_QWEN35_08B_ID), 'llm')
    assert.equal(resolveOnDevicePackKind(WEBGL_CORE_ONDEVICE_PACK_ID), 'asset-kit')
    assert.equal(resolveOnDevicePackKind('not-a-pack'), null)
  })

  it('recognizes a plugin-contributed native LLM engine as an engine pack', () => {
    assert.equal(isOnDeviceEnginePackId(NEEDLE_ENGINE_PACK_ID), true)
    assert.equal(isOnDeviceEnginePackId('needle2'), false)
    assert.equal(resolveOnDevicePackKind('needle-engine'), null)
  })

  it('resolves engine deps for models and skips installed engines', () => {
    assert.deepEqual(onDevicePackDependencies(SPEECH_ASR_ONDEVICE_ZH_ID), [SPEECH_ENGINE_PACK_ID])
    assert.deepEqual(onDevicePackDependencies(ONDEVICE_MODEL_QWEN35_08B_ID), [LLM_ENGINE_PACK_ID])
    assert.deepEqual(onDevicePackDependencies(toolOnlyModelId), [NEEDLE_ENGINE_PACK_ID])
    assert.deepEqual(onDevicePackDependencies(IMAGE_ONDEVICE_FAST_ID), [IMAGE_ENGINE_PACK_ID])
    assert.deepEqual(onDevicePackDependencies('ocr-ondevice-zh'), ['ocr-engine-ondevice'])
    assert.deepEqual(onDevicePackDependencies('detect-ondevice-face'), ['ocr-engine-ondevice'])
    assert.deepEqual(onDevicePackDependencies('detect-ondevice-object'), ['ocr-engine-ondevice'])
    assert.deepEqual(onDevicePackDependencies(MULTILINGUAL_PACK_ID), ['ocr-engine-ondevice'])
    assert.deepEqual(onDevicePackDependencies(SPEECH_ENGINE_PACK_ID), [])
    assert.deepEqual(onDevicePackDependencies(SPEECH_TTS_ONDEVICE_INSTRUCT_ID), [])
    assert.deepEqual(
      expandOnDeviceDownloadIds(SPEECH_ASR_ONDEVICE_ZH_ID, () => false),
      [SPEECH_ENGINE_PACK_ID, SPEECH_ASR_ONDEVICE_ZH_ID],
    )
    assert.deepEqual(
      expandOnDeviceDownloadIds(SPEECH_ASR_ONDEVICE_ZH_ID, () => true),
      [SPEECH_ASR_ONDEVICE_ZH_ID],
    )
    assert.deepEqual(expandOnDeviceDownloadIds(SPEECH_ENGINE_PACK_ID, () => true), [])
    assert.deepEqual(
      expandOnDeviceDownloadIds(SPEECH_ENGINE_PACK_ID, () => false),
      [SPEECH_ENGINE_PACK_ID],
    )
    assert.deepEqual(
      expandOnDeviceCancelIds(
        [SPEECH_ENGINE_PACK_ID],
        [
          { id: SPEECH_ENGINE_PACK_ID, phase: 'downloading' },
          { id: SPEECH_ASR_ONDEVICE_ZH_ID, phase: 'queued' },
          { id: ONDEVICE_MODEL_QWEN35_08B_ID, phase: 'queued' },
        ],
      ).sort(),
      [SPEECH_ASR_ONDEVICE_ZH_ID, SPEECH_ENGINE_PACK_ID].sort(),
    )
    assert.deepEqual(expandOnDeviceCancelIds([SPEECH_ASR_ONDEVICE_ZH_ID], []), [
      SPEECH_ASR_ONDEVICE_ZH_ID,
    ])
  })

  it('setup queue and settings panels go through the helper, not domain start* directly', () => {
    const queue = readFileSync(join(here, './setupQueue.ts'), 'utf8')
    const speech = readFileSync(
      join(here, '../../../plugins/speech-capture/web/SpeechSettingsPanel.tsx'),
      'utf8',
    )
    const image = readFileSync(join(here, '../../components/OnDeviceImagePanel.tsx'), 'utf8')
    const ocr = readFileSync(join(here, '../../components/OnDeviceOcrPanel.tsx'), 'utf8')
    const llm = readFileSync(join(here, '../../components/OnDeviceLlmPanel.tsx'), 'utf8')
    const setup = readFileSync(join(here, '../../views/OnDeviceSetup.tsx'), 'utf8')
    const sheet = readFileSync(join(here, '../../components/HostCapabilitySheet.tsx'), 'utf8')
    assert.match(queue, /startOnDevicePackDownload/)
    assert.match(setup, /getHostSetupQueue/)
    assert.doesNotMatch(sheet, /snap\.engine/)
    assert.match(sheet, /moduleListDownloadStatus/)
    assert.match(sheet, /chrome\.ondeviceSetup\.engineDownloading/)
    assert.match(sheet, /chrome\.ondeviceSetup\.modelDownloading/)
    assert.match(setup, /chrome\.ondeviceSetup\.engineDownloading/)
    assert.match(setup, /chrome\.ondeviceSetup\.modelDownloading/)
    assert.match(setup, /chrome\.ondeviceSetup\.speechEngine/)
    assert.match(setup, /chrome\.ondeviceSetup\.llmEngine/)
    assert.doesNotMatch(setup, /snap\.engine/)
    assert.doesNotMatch(setup, /engineNote/)
    assert.doesNotMatch(setup, /startOnDeviceLlmDownload\(/)
    assert.match(image, /queueOnDevicePackDownload/)
    assert.match(ocr, /queueOnDevicePackDownload/)
    for (const src of [speech, image, ocr, llm]) {
      assert.match(src, /startOnDevicePackDownload|queueOnDevicePackDownload/)
      assert.doesNotMatch(src, /startOnDeviceSpeechDownload\(/)
      assert.doesNotMatch(src, /startOnDeviceLlmDownload\(/)
      assert.doesNotMatch(src, /startOnDeviceImageDownload\(/)
    }
  })

  it('cores and engine loaders no longer keep a private downloadFile or verifySha256', () => {
    const files = [
      'speech/SpeechOnDeviceCore.kt',
      'speech/SpeechEngineLoader.kt',
      'image/ImageOnDeviceCore.kt',
      'image/ImageEngineLoader.kt',
      'llm/LlmOnDeviceCore.kt',
      'llm/LlmEngineLoader.kt',
      'llm/NeedleEngineLoader.kt',
      'assetkit/AssetKitCore.kt',
      'ocr/OcrOnDeviceCore.kt',
      'ocr/OcrEngineLoader.kt',
    ]
    for (const rel of files) {
      const src = readKotlin(rel)
      assert.doesNotMatch(src, /private fun downloadFile\(/)
      assert.doesNotMatch(src, /private fun verifySha256\(/)
      assert.doesNotMatch(src, /OkHttpClient/)
    }
    const installer = readKotlin('ondevice/OnDevicePackInstaller.kt')
    assert.match(installer, /fun downloadAndInstall\(/)
    assert.match(installer, /fun verifySha256\(/)
    assert.match(installer, /OkHttpClient/)
  })

  it('does not add webgl-core to boot level 3 or on-device settings panels', () => {
    const dock = readFileSync(join(root, 'src/lib/hostDockFirst.ts'), 'utf8')
    assert.doesNotMatch(dock, /webgl-core|asset-kit-core|queueWebglCore/)
    const speech = readFileSync(
      join(here, '../../../plugins/speech-capture/web/SpeechSettingsPanel.tsx'),
      'utf8',
    )
    const image = readFileSync(join(here, '../../components/OnDeviceImagePanel.tsx'), 'utf8')
    const llm = readFileSync(join(here, '../../components/OnDeviceLlmPanel.tsx'), 'utf8')
    for (const src of [speech, image, llm]) {
      assert.doesNotMatch(src, /webgl-core-ondevice|asset-kit-core/)
    }
  })

  it('Kotlin webgl core shas match the SPA catalog', () => {
    const catalog = JSON.parse(
      readFileSync(join(root, 'public/asset-kits/catalog.json'), 'utf8'),
    ) as { modules: { id: string; sha256: string; bytes: number }[] }
    const core = readKotlin('assetkit/AssetKitCore.kt')
    assert.doesNotMatch(core, /EditionCaps|OnDevicePackInstaller/)
    const kt = readKotlin('assetkit/WebglCorePackManifest.kt')
    assert.doesNotMatch(kt, /HostedPackBase/)
    const app = readFileSync(join(android, 'PocketApp.kt'), 'utf8')
    assert.doesNotMatch(app, /HostedPackBase/)
    assert.doesNotMatch(app, /packHostBase/)
    assert.match(core, /当前安装包没有立体游戏素材下载。/)
    assert.match(core, /"shipping_cap"/)
    const bridgeApi = readFileSync(
      join(
        root,
        'apps/mobile-shell/android/plugin-api/src/main/kotlin/app/sepzok/plugin/PluginRegistry.kt',
      ),
      'utf8',
    )
    assert.match(bridgeApi, /const val INSTALL_PARENT = "asset-kits"/)
    const hostBridge = readFileSync(join(android, 'bridge/PocketBridge.kt'), 'utf8')
    assert.doesNotMatch(hostBridge, /立体游戏素材下载/)
    assert.doesNotMatch(hostBridge, /AssetKitBridge/)
    assert.match(kt, /INSTALL_REL = "asset-kits\/webgl-core"/)
    for (const id of ['textures-core', 'sfx-core', 'character-kit']) {
      const row = catalog.modules.find((m) => m.id === id)
      assert.ok(row)
      const ktBytes = String(row!.bytes).replace(/\B(?=(\d{3})+(?!\d))/g, '_')
      assert.match(kt, new RegExp(row!.sha256))
      assert.match(kt, new RegExp(`${ktBytes}L`))
    }
  })
})
