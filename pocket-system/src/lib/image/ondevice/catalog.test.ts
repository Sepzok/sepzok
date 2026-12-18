import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, it } from 'node:test'
import { isAllowedOnDeviceModelUrl } from '../../llm/ondevice/hosts.ts'
import { IMAGE_ONDEVICE_FAST_ID } from './ids.ts'
import {
  assertOnDeviceImageCatalogSafe,
  downloadUrlsForImagePack,
  formatOnDeviceImageMb,
  getOnDeviceImagePack,
  ONDEVICE_IMAGE_PACKS,
  resolveOnDeviceImageSourceUrls,
} from './catalog.ts'

const here = dirname(fileURLToPath(import.meta.url))
const panelSrc = readFileSync(
  join(here, '../../../components/OnDeviceImagePanel.tsx'),
  'utf8',
)

describe('on-device image catalog', () => {
  it('lists SD-Turbo with a verified ModelScope download URL', () => {
    assert.equal(ONDEVICE_IMAGE_PACKS.length, 1)
    const pack = getOnDeviceImagePack(IMAGE_ONDEVICE_FAST_ID)
    assert.ok(pack)
    assert.equal(pack.fileName, 'sd_turbo.safetensors')
    assert.equal(pack.sizeBytes, 5_214_561_328)
    assert.equal(
      pack.sha256,
      '3f067a1b943cf162f2b8f8588f6cf5824bd5b4c7d1d88d87164b9ca123616549',
    )
    assert.equal(pack.modelScopeId, 'AI-ModelScope/sd-turbo')
    assert.equal(pack.urls.pocket, '')
    assert.equal(
      pack.urls.cnMirror,
      'https://www.modelscope.cn/models/AI-ModelScope/sd-turbo/resolve/master/sd_turbo.safetensors',
    )
    assert.ok(isAllowedOnDeviceModelUrl(pack.urls.cnMirror))
    assert.equal(
      pack.urls.original,
      'https://huggingface.co/stabilityai/sd-turbo/resolve/main/sd_turbo.safetensors',
    )
    assert.equal(formatOnDeviceImageMb(pack.sizeBytes), 4973)
    assert.doesNotThrow(() => assertOnDeviceImageCatalogSafe())
  })

  it('download URLs are ModelScope only — no Hugging Face and no empty CloudBase path', () => {
    const pack = getOnDeviceImagePack(IMAGE_ONDEVICE_FAST_ID)!
    const urls = downloadUrlsForImagePack(pack)
    assert.deepEqual(urls, [pack.urls.cnMirror])
    assert.ok(urls.every((u) => /modelscope\.cn/.test(u)))
    assert.ok(urls.every((u) => !/huggingface\.co/.test(u)))
  })

  it('PackSourceLinks original is the China mirror, not Hugging Face', () => {
    const pack = getOnDeviceImagePack(IMAGE_ONDEVICE_FAST_ID)!
    const urls = resolveOnDeviceImageSourceUrls(pack)
    assert.equal(urls.pocket, '')
    assert.equal(urls.original, pack.urls.cnMirror)
    assert.match(urls.original, /modelscope\.cn/)
    assert.doesNotMatch(urls.original, /huggingface\.co/)
  })

  it('settings panel wires catalog sources and an Android download path', () => {
    assert.match(panelSrc, /PackSourceLinks/)
    assert.match(panelSrc, /resolveOnDeviceImageSourceUrls/)
    assert.match(panelSrc, /startOnDevicePackDownload|queueOnDevicePackDownload/)
    assert.match(panelSrc, /IMAGE_ENGINE_PACK_ID/)
    assert.match(panelSrc, /isImageEnginePackId/)
    assert.match(panelSrc, /canUseOnDeviceImage/)
    assert.match(panelSrc, /OnDeviceRuntimeRow/)
    assert.match(panelSrc, /loadOnDeviceImagePack/)
    assert.match(panelSrc, /unloadOnDeviceImagePack/)
    assert.match(panelSrc, /noteImagePackUserManaged/)
    assert.match(panelSrc, /settings\.ondevice\.load/)
    assert.match(panelSrc, /settings\.ondevice\.unload/)
    assert.match(panelSrc, /settings\.ondevice\.download/)
    assert.match(panelSrc, /settings\.ondeviceImage\.needInstalled/)
    assert.match(panelSrc, /ev\.event === 'status' \|\| ev\.event === 'load'/)
    assert.match(panelSrc, /ondevice-image-studio/)
    assert.match(panelSrc, /settings\.ondeviceImage\.steps/)
    assert.match(panelSrc, /settings\.ondeviceImage\.cfg/)
    assert.doesNotMatch(panelSrc, /href=""/)
  })
})
