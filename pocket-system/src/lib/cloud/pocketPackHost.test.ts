import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  ASSET_KIT_HOST_BASE,
  OFFICIAL_PACK_HOSTS,
  ONDEVICE_MODEL_HOST_BASE,
  pocketHostedAssetModuleUrl,
  pocketHostedFileUrl,
} from './pocketPackHost.ts'
import {
  ASSET_KIT_HOST_BASE as absentAssetHost,
  DISPLAY_ONLINE_URL as absentOnline,
  HELP_DOC_ASSETS_BASE as absentHelp,
  LEGACY_HOST_NAME as absentLegacy,
  OFFICIAL_PACK_HOSTS as absentPackHosts,
  SITE_HOME_URL as absentHome,
  WALLPAPER_HOST_BASE as absentWallpaper,
  pocketHostedAssetModuleUrl as absentAssetModuleUrl,
} from './pocketPackHostAbsent.ts'
import { pocketHostedOnDeviceModelUrl } from '../llm/ondevice/hosted.ts'
import { isAllowedOnDeviceModelUrl, ONDEVICE_ALLOWED_HOSTS } from '../llm/ondevice/hosts.ts'

describe('pocket pack host', () => {
  it('returns an empty string when any piece is missing', () => {
    assert.equal(pocketHostedFileUrl('', 'pack', 'file.gguf'), '')
    assert.equal(pocketHostedFileUrl(ONDEVICE_MODEL_HOST_BASE, '', 'file.gguf'), '')
    assert.equal(pocketHostedFileUrl(ONDEVICE_MODEL_HOST_BASE, 'pack', ''), '')
    assert.equal(pocketHostedFileUrl('   ', 'pack', 'file.gguf'), '')
    assert.equal(pocketHostedAssetModuleUrl('', 'cc0-pbr'), '')
    assert.equal(pocketHostedAssetModuleUrl(ASSET_KIT_HOST_BASE, ''), '')
    assert.equal(absentAssetModuleUrl(ASSET_KIT_HOST_BASE, 'cc0-pbr'), '')
    assert.equal(absentAssetHost, '')
    assert.equal(absentHelp, '')
    assert.equal(absentWallpaper, '')
    assert.equal(absentOnline, '')
    assert.equal(absentHome, '')
    assert.equal(absentLegacy, '')
  })

  it('joins a caller-supplied host, pack id, and file name', () => {
    assert.equal(
      pocketHostedFileUrl(
        'https://packs.example/llm-packs',
        'llm-engine-ondevice',
        'engine.tar.bz2',
      ),
      'https://packs.example/llm-packs/llm-engine-ondevice/engine.tar.bz2',
    )
  })

  it('builds no pack url when the shelf host is absent', () => {
    assert.equal(pocketHostedOnDeviceModelUrl('qwen35-08b', 'model.gguf'), '')
    assert.equal(pocketHostedAssetModuleUrl(ASSET_KIT_HOST_BASE, 'cc0-pbr'), '')
    assert.deepEqual([...OFFICIAL_PACK_HOSTS], [])
    assert.deepEqual(absentPackHosts, [])
    const openHosts = new Set<string>(ONDEVICE_ALLOWED_HOSTS)
    assert.equal(openHosts.has('www.modelscope.cn'), true)
    assert.equal(openHosts.has('github.com'), true)
    assert.equal(
      isAllowedOnDeviceModelUrl(
        'https://www.modelscope.cn/models/unsloth/Qwen3.5-0.8B-GGUF/resolve/master/file.gguf',
      ),
      true,
    )
    assert.equal(isAllowedOnDeviceModelUrl('https://evil.example/file.gguf'), false)
  })
})
