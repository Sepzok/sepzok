import assert from 'node:assert/strict'
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import { engineRecordsFromPlugins } from '../../../packages/plugin-tools/generate-ondevice-engines.mjs'
import {
  ONDEVICE_ENGINES,
  ondeviceEngineByChannel,
  ondeviceEngineByModality,
  ondeviceSlotBackendId,
} from './ondeviceEngines.generated.ts'

describe('on-device engine declarations', () => {
  it('resolves a present engine and fails when that modality is absent', () => {
    assert.equal(ondeviceEngineByModality('llm').pluginId, 'ondevice-engine-llamacpp')
    assert.equal(ondeviceSlotBackendId('llm'), 'llm-ondevice-llamacpp')
    assert.equal(ondeviceEngineByChannel('ocrRpc')?.nativeMethodPrefix, 'ocr/')
    assert.equal(ondeviceEngineByChannel('detectRpc')?.pluginId, 'ondevice-engine-ort')
    assert.equal(ondeviceEngineByModality('speech').archive, 'sherpa-onnx-1.13.5-arm64.tar.bz2')
    assert.throws(() => ondeviceEngineByModality('removed'), /not declared once/)
  })

  it('rejects a plugin that drops its engine declaration', () => {
    assert.throws(
      () => engineRecordsFromPlugins([{ id: 'ondevice-engine-llamacpp', ondeviceEngines: [] }]),
      /does not declare an on-device engine/,
    )
    assert.throws(
      () =>
        engineRecordsFromPlugins([
          {
            id: 'ondevice-engine-llamacpp',
            ondeviceEngines: [
              {
                slotBackendId: 'llm-ondevice-llamacpp',
                backendId: 'llamacpp',
                modality: 'llm',
                format: 'gguf',
              },
              {
                slotBackendId: 'llm-ondevice-other',
                backendId: 'llamacpp',
                modality: 'llm',
                format: 'gguf',
              },
            ],
          },
        ]),
      /duplicate on-device modality llm/,
    )
  })

  it('keeps engine plugin ids out of the kernel call sites', () => {
    const bridge = readFileSync(new URL('../onDeviceHostBridge.ts', import.meta.url), 'utf8')
    const router = readFileSync(new URL('./slotRouter.ts', import.meta.url), 'utf8')
    assert.equal(bridge.includes('ondevice-engine-llamacpp'), false)
    assert.equal(bridge.includes('ondevice-engine-sherpa'), false)
    assert.equal(router.includes('llm-ondevice-llamacpp'), false)
    assert.equal(router.includes('decision-ondevice-ort'), false)
    for (const rel of [
      './plugins/onDeviceCapabilityInvoke.ts',
      './hostPluginMeta.ts',
      '../llm/providerTest.ts',
      '../llm/ondevice/infer.ts',
    ]) {
      const text = readFileSync(new URL(rel, import.meta.url), 'utf8')
      assert.equal(text.includes('decision-ondevice-ort'), false, rel)
      assert.equal(text.includes('decision-ondevice-facade'), false, rel)
      assert.equal(text.includes('llm-ondevice-llamacpp'), false, rel)
      assert.equal(text.includes('ondevice-engine-llamacpp'), false, rel)
    }
  })

  it('requires a facade only when the engine manifest asks for one', () => {
    const decisionWithoutFlag = {
      id: 'ondevice-engine-decision',
      ondeviceEngines: [
        {
          slotBackendId: 'decision-ondevice-ort',
          backendId: 'ort',
          modality: 'decision',
          format: 'onnx',
          nativeChannel: 'decisionRpc',
        },
      ],
    }
    assert.doesNotThrow(() => engineRecordsFromPlugins([decisionWithoutFlag]))
    assert.throws(
      () =>
        engineRecordsFromPlugins([
          {
            id: 'ondevice-engine-image',
            ondeviceEngines: [
              {
                slotBackendId: 'image-ondevice-sdcpp',
                backendId: 'sdcpp',
                modality: 'image',
                format: 'safetensors',
                requiresKernelFacade: true,
              },
            ],
          },
        ]),
      /needs kernelFacadeId/,
    )
    assert.throws(
      () =>
        engineRecordsFromPlugins([
          {
            id: 'ondevice-engine-image',
            ondeviceEngines: [
              {
                slotBackendId: 'image-ondevice-sdcpp',
                backendId: 'sdcpp',
                modality: 'image',
                format: 'safetensors',
                requiresKernelFacade: false,
                kernelFacadeId: 'image-ondevice-facade',
              },
            ],
          },
        ]),
      /requiresKernelFacade must be true/,
    )
  })

  it('fails when a kernel source quotes an engine id again', () => {
    const ids = ONDEVICE_ENGINES.flatMap((engine) =>
      engine.kernelFacadeId
        ? [engine.slotBackendId, engine.kernelFacadeId]
        : [engine.slotBackendId],
    )
    assert.ok(ids.includes('image-ondevice-sdcpp'))
    assert.ok(ids.includes('ocr-ondevice-rapid'))
    assert.ok(ids.includes('detect-ondevice-ort'))
    const root = fileURLToPath(new URL('.', import.meta.url))
    const files: string[] = []
    const walk = (dir: string) => {
      for (const name of readdirSync(dir)) {
        const path = join(dir, name)
        if (statSync(path).isDirectory()) walk(path)
        else files.push(path)
      }
    }
    walk(root)
    const sources = files.filter(
      (file) =>
        file.endsWith('.ts') &&
        !file.includes('.test.') &&
        !file.includes('.generated.') &&
        !file.includes('.assembled.') &&
        !file.includes('registrars.bundle-'),
    )
    assert.ok(sources.length > 10)
    for (const file of sources) {
      const text = readFileSync(file, 'utf8')
      for (const id of ids) {
        assert.equal(text.includes(`'${id}'`) || text.includes(`"${id}"`), false, `${file} quotes ${id}`)
      }
    }
    const repoRoot = fileURLToPath(new URL('../../..', import.meta.url))
    assert.equal(
      existsSync(
        join(repoRoot, 'plugins/ondevice-engine-sdcpp/web/registerImageOnDevice.ts'),
      ),
      true,
    )
  })

  it('reads the catalog migration key from the generated model ids', () => {
    const text = readFileSync(new URL('../llm/ondevice/migrate.ts', import.meta.url), 'utf8')
    assert.equal(text.includes('qwen35'), false)
    assert.equal(text.includes('ONDEVICE_CATALOG_MIGRATION_KEYS'), true)
  })
})
