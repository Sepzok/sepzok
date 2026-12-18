import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { HOST_TTS_CACHE_APP_ID } from '../../../plugins/speech-synthesis/web/ttsClipCache.ts'
import { parseStorageItemId, storageItemId } from './ids.ts'
import { gatherStorageInventory, type StorageInventoryDeps } from './inventory.ts'
import { releaseStorageItems, type StorageReleaseDeps } from './release.ts'
import type { OnDeviceMemoryStatus } from '../ondevice/memory.ts'

function emptyRam(): OnDeviceMemoryStatus {
  return {
    policy: {
      lazyLoadLlm: true,
      autoUnloadOnBackground: true,
      autoUnloadOnLowMemory: true,
    },
    loadedLlmModelId: '',
    loadedAsrPackId: '',
    loadedTtsPackId: '',
    loadedImagePackId: '',
    speechEngineInstalled: false,
    totalRamMb: 8000,
    availMb: 3000,
    processPssMb: 400,
  }
}

function webDeps(over: Partial<StorageInventoryDeps> = {}): StorageInventoryDeps {
  return {
    listApps: async () => [],
    appStorageBytes: async () => 0,
    ttsBytesByApp: async () => new Map(),
    memoryStatus: () => null,
    canUseMemory: () => false,
    nativeDiskItems: () => [],
    canUseNativeDisk: () => false,
    webQuota: async () => ({ used: 12, quota: 100 }),
    ...over,
  }
}

describe('storage item ids', () => {
  it('keeps ram and disk of the same pack distinct', () => {
    const ram = storageItemId('ram-llm', 'qwen35-08b')
    const disk = storageItemId('llm-pack', 'qwen35-08b')
    assert.notEqual(ram, disk)
    assert.deepEqual(parseStorageItemId(ram), { kind: 'ram-llm', sourceId: 'qwen35-08b' })
    assert.deepEqual(parseStorageItemId(disk), { kind: 'llm-pack', sourceId: 'qwen35-08b' })
  })

  it('keeps tts cache and app data of the same app distinct', () => {
    const tts = storageItemId('tts-cache', 'shop')
    const data = storageItemId('app-data', 'shop')
    assert.notEqual(tts, data)
  })
})

describe('gatherStorageInventory', () => {
  it('web path lists tts-cache and app-data and omits ram', async () => {
    const inv = await gatherStorageInventory(
      webDeps({
        listApps: async () => [{ id: 'shop', name: '面馆' }],
        appStorageBytes: async () => 40,
        ttsBytesByApp: async () =>
          new Map([
            [HOST_TTS_CACHE_APP_ID, 8],
            ['shop', 12],
          ]),
      }),
    )
    assert.equal(inv.ram, null)
    assert.ok(inv.webQuota)
    assert.equal(inv.webQuota?.used, 12)
    const kinds = inv.items.map((row) => row.kind).sort()
    assert.deepEqual(kinds, ['app-data', 'tts-cache', 'tts-cache'])
    assert.ok(inv.items.every((row) => row.kind !== 'ram-llm'))
    assert.ok(!inv.items.some((row) => row.id === 'estimate'))
  })

  it('does not treat navigator estimate as the inventory', async () => {
    const inv = await gatherStorageInventory(
      webDeps({
        webQuota: async () => ({ used: 999_999, quota: 1_000_000 }),
        ttsBytesByApp: async () => new Map([[HOST_TTS_CACHE_APP_ID, 4]]),
      }),
    )
    assert.equal(inv.items.length, 1)
    assert.equal(inv.items[0]?.kind, 'tts-cache')
    assert.equal(inv.items[0]?.bytes, 4)
    assert.notEqual(inv.items[0]?.bytes, inv.webQuota?.used)
  })

  it('android mock lists native packs including image-pack and ram rows without fake MB', async () => {
    const status = emptyRam()
    status.loadedLlmModelId = 'qwen35-08b'
    status.loadedImagePackId = 'image-ondevice-fast'
    const inv = await gatherStorageInventory(
      webDeps({
        canUseMemory: () => true,
        memoryStatus: () => status,
        canUseNativeDisk: () => true,
        nativeDiskItems: () => [
          { kind: 'llm-pack', id: 'qwen35-08b', bytes: 740_000_000 },
          { kind: 'speech-pack', id: 'speech-asr-ondevice-zh', bytes: 80_000_000 },
          { kind: 'speech-engine', id: 'speech-engine-ondevice', bytes: 10_000_000 },
          { kind: 'emotion-engine', id: 'speech-emotion-engine-ondevice', bytes: 20_000_000 },
          { kind: 'image-pack', id: 'image-ondevice-fast', bytes: 5_000_000_000 },
          { kind: 'image-engine', id: 'image-engine-ondevice', bytes: 18_000_000 },
          { kind: 'llm-engine', id: 'llm-engine-ondevice', bytes: 2_000_000 },
          { kind: 'llm-engine', id: 'needle-engine-ondevice', bytes: 14_000_000 },
          { kind: 'asset-kit-core', id: 'webgl-core-ondevice', bytes: 4_091_138 },
        ],
        webQuota: async () => ({ used: 1, quota: 2 }),
      }),
    )
    assert.equal(inv.webQuota, null)
    assert.ok(inv.ram)
    const ramLlm = inv.items.find((row) => row.kind === 'ram-llm')
    const diskLlm = inv.items.find((row) => row.kind === 'llm-pack')
    const image = inv.items.find((row) => row.kind === 'image-pack')
    assert.ok(ramLlm)
    assert.equal(ramLlm?.bytes, null)
    assert.notEqual(ramLlm?.id, diskLlm?.id)
    assert.equal(diskLlm?.bytes, 740_000_000)
    assert.equal(image?.bytes, 5_000_000_000)
    assert.ok(inv.items.some((row) => row.kind === 'emotion-engine'))
    assert.ok(inv.items.some((row) => row.kind === 'image-engine'))
    assert.ok(inv.items.some((row) => row.kind === 'llm-engine'))
    const nativeEngine = inv.items.find(
      (row) => row.kind === 'llm-engine' && row.sourceId === 'needle-engine-ondevice',
    )
    assert.ok(nativeEngine)
    assert.equal(nativeEngine?.titleKey, 'settings.ondevice.actionEngine')
    assert.ok(inv.items.some((row) => row.kind === 'asset-kit-core'))
  })

  it('skips zero-byte app data', async () => {
    const inv = await gatherStorageInventory(
      webDeps({
        listApps: async () => [{ id: 'empty', name: '空' }],
        appStorageBytes: async () => 0,
      }),
    )
    assert.equal(inv.items.length, 0)
  })

  it('labels a downloaded model with no family as unlisted and clearable', async () => {
    const inv = await gatherStorageInventory(
      webDeps({
        canUseNativeDisk: () => true,
        nativeDiskItems: () => [{ kind: 'llm-pack', id: 'retired-family', bytes: 1000 }],
      }),
    )
    const row = inv.items.find((item) => item.kind === 'llm-pack')
    assert.equal(row?.titleKey, 'settings.storage.llmPack.unlisted')
    assert.equal(row?.action, 'clear')
  })
})

describe('releaseStorageItems', () => {
  function tracking(): StorageReleaseDeps & { log: string[] } {
    const log: string[] = []
    return {
      log,
      unloadRam: (target) => {
        log.push(`unload:${Object.keys(target).join(',')}`)
      },
      clearTts: async (appId) => {
        log.push(`tts:${appId}`)
      },
      clearAppData: async (appId) => {
        log.push(`app:${appId}`)
      },
      removeLlmPack: (id) => {
        log.push(`llm:${id}`)
      },
      removeSpeechPack: (id) => {
        log.push(`speech:${id}`)
      },
      removeSpeechEngine: () => {
        log.push('speech-engine')
      },
      removeEmotionEngine: () => {
        log.push('emotion')
      },
      removeImagePack: (id) => {
        log.push(`image:${id}`)
      },
      removeImageEngine: () => {
        log.push('image-engine')
      },
      removeLlmEngine: (id) => {
        log.push(`llm-engine:${id}`)
      },
      removeAssetKitCore: () => {
        log.push('asset-kit-core')
      },
      removeOcrPack: (id) => {
        log.push(`ocr:${id}`)
      },
      removeOcrEngine: () => {
        log.push('ocr-engine')
      },
      removeDetectPack: (id) => {
        log.push(`detect:${id}`)
      },
      removeDecisionPack: (id) => {
        log.push(`decision:${id}`)
      },
    }
  }

  it('releases a single row', async () => {
    const deps = tracking()
    await releaseStorageItems([storageItemId('app-data', 'shop')], deps)
    assert.deepEqual(deps.log, ['app:shop'])
  })

  it('releases mixed ram unload and disk clear of the same pack plus same-app tts and data', async () => {
    const deps = tracking()
    await releaseStorageItems(
      [
        storageItemId('ram-llm', 'qwen35-08b'),
        storageItemId('llm-pack', 'qwen35-08b'),
        storageItemId('tts-cache', 'shop'),
        storageItemId('app-data', 'shop'),
      ],
      deps,
    )
    assert.deepEqual(deps.log, [
      'unload:llm',
      'llm:qwen35-08b',
      'tts:shop',
      'app:shop',
    ])
  })

  it('throws on unknown id and never calls deleteApp', async () => {
    const deps = tracking()
    await assert.rejects(
      () => releaseStorageItems(['not-a-row'], deps),
      /unknown storage item/,
    )
    assert.deepEqual(deps.log, [])
    assert.ok(!Object.values(deps).some((fn) => String(fn).includes('deleteApp')))
  })
})

describe('storage release source', () => {
  it('clears app data and does not uninstall', async () => {
    const { readFileSync } = await import('node:fs')
    const src = readFileSync(new URL('./release.ts', import.meta.url), 'utf8')
    assert.match(src, /clearAppStorage/)
    assert.doesNotMatch(src, /deleteApp/)
  })
})
