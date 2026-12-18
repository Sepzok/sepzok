import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  HOSTED_ASSET_KIT_IDS,
  hostedCloudRel,
  hostedGitignorePaths,
  hostedModuleUrl,
  hostedSharedRel,
  isHostedAssetKitId,
} from './hosted-asset-kit-bodies.mjs'

describe('hosted-asset-kit-bodies', () => {
  it('maps the 80MB-class CC0 packs off git', () => {
    assert.equal(isHostedAssetKitId('cc0-hdri-world'), true)
    assert.equal(isHostedAssetKitId('cc0-pbr'), true)
    assert.equal(isHostedAssetKitId('textures-hi'), true)
    assert.equal(isHostedAssetKitId('portrait-kit'), true)
    assert.equal(isHostedAssetKitId('textures-core'), false)
    assert.equal(
      hostedSharedRel('cc0-hdri-world'),
      'src/lib/presets/webgl-shared/cc0HdriWorld.js',
    )
    assert.equal(
      hostedCloudRel('cc0-pbr'),
      'content/asset-kits/modules/cc0-pbr.js',
    )
    assert.equal(hostedModuleUrl('cc0-hdri-world', ''), '')
    assert.match(
      hostedModuleUrl('cc0-hdri-world', 'https://cdn.example.test'),
      /^https:\/\/cdn\.example\.test\/asset-kits\/modules\/cc0-hdri-world\.js$/,
    )
    assert.ok(HOSTED_ASSET_KIT_IDS.includes('cc0-pbr-nature'))
    assert.equal(isHostedAssetKitId('p3d-studio'), true)
  })

  it('lists gitignore paths for bodies and Poly Haven high inputs', () => {
    const paths = hostedGitignorePaths()
    assert.ok(paths.includes('src/lib/presets/webgl-shared/cc0HdriWorld.js'))
    assert.ok(paths.includes('src/lib/presets/webgl-shared/portraitKit.js'))
    assert.ok(paths.includes('cloud/'))
    assert.ok(!paths.includes('cloud/content/asset-kits/modules/cc0-hdri-world.js'))
    assert.ok(paths.includes('scripts/portrait-src/'))
    assert.ok(paths.includes('third_party/polyhaven-cc0-world/hdri/'))
    assert.ok(paths.includes('third_party/polyhaven-cc0/pbr/'))
  })
})
