import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { beforeEach, describe, it } from 'node:test'
import { IMAGE_ONDEVICE_FAST_ID } from './ids.ts'
import {
  generateOnDeviceImage,
  normalizeOnDeviceImageSize,
  OnDeviceImageError,
  resolveOnDeviceImageGeneratePackId,
} from './infer.ts'
import {
  markOnDeviceImagePackActive,
  markOnDeviceImagePackInstalled,
} from './prefs.ts'

const here = dirname(fileURLToPath(import.meta.url))
const inferSrc = readFileSync(join(here, 'infer.ts'), 'utf8')
const coreSrc = readFileSync(
  join(
    here,
    '../../../../plugins/ondevice-engine-sdcpp/android/src/main/kotlin/app/sepzok/runtime/image/ImageOnDeviceCore.kt',
  ),
  'utf8',
)

describe('on-device image infer', () => {
  it('accepts 512 and 768 and rejects other sizes', () => {
    assert.equal(normalizeOnDeviceImageSize(512), 512)
    assert.equal(normalizeOnDeviceImageSize(768), 768)
    assert.throws(() => normalizeOnDeviceImageSize(256), OnDeviceImageError)
    assert.throws(() => normalizeOnDeviceImageSize(1024), OnDeviceImageError)
  })

  it('rejects empty prompt with a code before touching native', async () => {
    await assert.rejects(
      () => generateOnDeviceImage({ prompt: '   ' }),
      (err: unknown) => {
        assert.ok(err instanceof OnDeviceImageError)
        assert.equal(err.code, 'empty_prompt')
        assert.doesNotMatch(err.message, /pocket\.ai|cloud|pocket-api/i)
        return true
      },
    )
  })

  it('rejects missing imageRpc with a code and no cloud fallback', async () => {
    await assert.rejects(
      () => generateOnDeviceImage({ prompt: '一只猫', size: 512 }),
      (err: unknown) => {
        assert.ok(err instanceof OnDeviceImageError)
        assert.equal(err.code, 'need_installed')
        assert.doesNotMatch(err.message, /pocket\.ai|cloud|pocket-api/i)
        return true
      },
    )
  })

  it('generate auto-starts before native RPC and does not fall back to cloud', () => {
    assert.match(inferSrc, /autoStartOnDeviceImagePack/)
    assert.match(inferSrc, /resolveOnDeviceImageGeneratePackId/)
    assert.match(inferSrc, /loadAsync/)
    assert.match(inferSrc, /generateAsync/)
    assert.match(inferSrc, /normalizeOnDeviceImageSteps/)
    assert.match(inferSrc, /normalizeOnDeviceImageCfg/)
    assert.match(inferSrc, /onStep/)
    assert.match(inferSrc, /unloadOnDeviceImagePack/)
    assert.doesNotMatch(inferSrc, /IMAGE_ONDEVICE_FAST_ID/)
    assert.doesNotMatch(inferSrc, /pocket\.ai|cloud\/v1|pocket-api/)
  })
})

const mem = new Map<string, string>()

function installStorage(): void {
  mem.clear()
  ;(globalThis as { localStorage?: Storage }).localStorage = {
    get length() {
      return mem.size
    },
    clear() {
      mem.clear()
    },
    getItem(key: string) {
      return mem.has(key) ? mem.get(key)! : null
    },
    setItem(key: string, value: string) {
      mem.set(key, value)
    },
    removeItem(key: string) {
      mem.delete(key)
    },
    key() {
      return null
    },
  } as Storage
}

describe('resolve on-device image generate pack', { concurrency: false }, () => {
  beforeEach(() => {
    installStorage()
  })

  it('uses the enabled pack and refuses a disabled or unknown id', () => {
    assert.throws(
      () => resolveOnDeviceImageGeneratePackId(),
      (err: unknown) =>
        err instanceof OnDeviceImageError && err.code === 'need_engine',
    )
    markOnDeviceImagePackInstalled(IMAGE_ONDEVICE_FAST_ID, { select: false })
    assert.throws(
      () => resolveOnDeviceImageGeneratePackId(),
      (err: unknown) =>
        err instanceof OnDeviceImageError && err.code === 'need_enabled',
    )
    markOnDeviceImagePackActive(IMAGE_ONDEVICE_FAST_ID)
    assert.equal(resolveOnDeviceImageGeneratePackId(), IMAGE_ONDEVICE_FAST_ID)
    assert.throws(
      () => resolveOnDeviceImageGeneratePackId('missing-pack'),
      (err: unknown) =>
        err instanceof OnDeviceImageError && err.code === 'unknown_pack',
    )
    markOnDeviceImagePackActive('')
    assert.throws(
      () => resolveOnDeviceImageGeneratePackId(IMAGE_ONDEVICE_FAST_ID),
      (err: unknown) =>
        err instanceof OnDeviceImageError && err.code === 'need_enabled',
    )
  })
})

describe('on-device image native lifecycle', () => {
  it('exposes loadAsync / unload and generate does not loadPack', () => {
    assert.match(coreSrc, /"loadAsync"/)
    assert.match(coreSrc, /fun releaseLoaded/)
    assert.match(coreSrc, /"unload"/)
    assert.match(coreSrc, /"not_loaded"/)
    assert.match(coreSrc, /compareAndSet\(false, true\)/)
    assert.match(coreSrc, /ImageEngine\.ensureReady/)
    assert.match(coreSrc, /"generateAsync"/)
    assert.match(coreSrc, /ImageGenParams\.parse/)
    const generateFn = coreSrc.slice(coreSrc.indexOf('private fun generateParsed('))
    const nextFn = generateFn.search(/\n    private fun (?!generateParsed)/)
    const body = nextFn >= 0 ? generateFn.slice(0, nextFn) : generateFn
    assert.doesNotMatch(body, /loadPack\(/)
    assert.match(body, /synchronized\(lock\) \{ loadedPackId \}/)
    assert.match(body, /not_loaded/)
    assert.match(body, /ImageEngine\.ensureReady/)
    assert.match(body, /phase", "step"/)
    assert.doesNotMatch(body, /pocket\.ai|cloud\/v1|pocket-api/)
  })

  it('throwFrom and waitFor keep native detail instead of downloadFailed', () => {
    assert.match(inferSrc, /parseOnDeviceBridgeError/)
    const throwFrom = inferSrc.slice(inferSrc.indexOf('function throwFrom'))
    const throwBody = throwFrom.slice(0, throwFrom.indexOf('\nexport '))
    assert.match(throwBody, /parsed\.detail/)
    const wait = inferSrc.slice(inferSrc.indexOf('if (ev.phase === \'error\')'))
    assert.match(wait, /parsed\.detail/)
    assert.doesNotMatch(wait, /new OnDeviceImageError\(\s*ev\.error/)
  })
})
