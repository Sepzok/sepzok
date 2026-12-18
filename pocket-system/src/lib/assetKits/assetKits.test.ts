import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { describe, it, beforeEach } from 'node:test'
import {
  assertShaMatch,
  ensureWorkspaceAssetModule,
  getBuiltinAssetKitPack,
  mergeAssetKitCatalogs,
  parseAssetKitCatalog,
  resetBuiltinAssetKitForTests,
  setBuiltinAssetKitForTests,
  setRemoteModulesForTests,
  resetRemoteModulesForTests,
  resolveAssetKitModuleBody,
  ASSET_KIT_FORMAT,
  CLOUD_ONLY_MODULE_IDS,
  BUILTIN_CORE_MODULE_IDS,
  isAssetKitStub,
  compactExternalAssetKitFiles,
  EXTERNAL_ASSET_KIT_WORKSPACE,
} from './index.ts'
import { resetActiveAssetKitCache } from './active.ts'

function sha(text: string): string {
  return createHash('sha256').update(text).digest('hex')
}

const SAMPLE_BODY =
  ';(function(g){g.PocketWebGLAssets={version:99,url:function(){throw new Error("x")}}})(typeof globalThis!=="undefined"?globalThis:this);\n'

function sampleCatalog(bodySha: string) {
  return parseAssetKitCatalog({
    format: ASSET_KIT_FORMAT,
    version: 1,
    packVersion: '2026.08.08.1',
    minAppVersion: '1.0.41',
    modules: [
      {
        id: 'textures-core',
        title: 'Textures',
        global: 'PocketWebGLAssets',
        workspacePath: 'lib/starterAssets.js',
        bytes: Buffer.byteLength(SAMPLE_BODY),
        sha256: bodySha,
        file: 'modules/textures-core.js',
        tags: ['3d', 'texture'],
        builtin: true,
      },
      {
        id: 'bgm-kit',
        title: 'BGM',
        global: 'PocketWebGLBgm',
        workspacePath: 'lib/bgmKit.js',
        bytes: 10,
        sha256: sha('bgm'),
        file: 'modules/bgm-kit.js',
        tags: ['audio'],
        builtin: true,
      },
    ],
  })
}

describe('assetKits parse / sha', () => {
  it('parses catalog and rejects bad format', () => {
    const bodySha = sha(SAMPLE_BODY)
    const cat = sampleCatalog(bodySha)
    assert.equal(cat.modules.length, 2)
    assert.throws(
      () =>
        parseAssetKitCatalog({
          format: 'nope',
          version: 1,
          packVersion: '1',
          minAppVersion: '1',
          modules: cat.modules,
        }),
      /format/,
    )
  })

  it('assertShaMatch fails closed on mismatch', () => {
    assert.throws(
      () => assertShaMatch('a'.repeat(64), 'b'.repeat(64), 'textures-core'),
      /sha256 不匹配/,
    )
    assert.doesNotThrow(() =>
      assertShaMatch('ab'.repeat(32), 'AB'.repeat(32), 'textures-core'),
    )
  })
})

describe('assetKits merge / ensure / builtin fallback', () => {
  beforeEach(() => {
    resetBuiltinAssetKitForTests()
    resetRemoteModulesForTests()
    resetActiveAssetKitCache()
  })

  it('merge overlays remote module meta keeping builtin flag', () => {
    const bodySha = sha(SAMPLE_BODY)
    const builtin = sampleCatalog(bodySha)
    const remote = parseAssetKitCatalog({
      ...builtin,
      packVersion: '2099.01.01.1',
      modules: [
        {
          ...builtin.modules[0]!,
          sha256: sha('remote-body'),
          title: 'Remote textures',
          builtin: false,
        },
      ],
    })
    const merged = mergeAssetKitCatalogs(builtin, remote)
    assert.equal(merged.packVersion, '2099.01.01.1')
    const tex = merged.modules.find((m) => m.id === 'textures-core')
    assert.equal(tex?.title, 'Remote textures')
    assert.equal(tex?.builtin, true)
    assert.ok(merged.modules.some((m) => m.id === 'bgm-kit'))
  })

  it('ensure writes builtin module into workspace without cloud', async () => {
    const bodySha = sha(SAMPLE_BODY)
    setBuiltinAssetKitForTests({
      catalog: sampleCatalog(bodySha),
      modules: {
        'textures-core': SAMPLE_BODY,
        'bgm-kit': 'bgm',
      },
    })
    resetActiveAssetKitCache()
    const files: Record<string, string> = {
      'index.html':
        '<!doctype html><html><body>\n' +
        '<script src="./lib/three.min.js"></script>\n' +
        '<script src="./main.js"></script>\n' +
        '</body></html>',
    }
    const result = await ensureWorkspaceAssetModule(files, 'textures-core')
    assert.equal(result.written, true)
    assert.equal(result.source, 'builtin')
    assert.ok(isAssetKitStub(files['lib/starterAssets.js']))
    assert.match(files['lib/starterAssets.js'] || '', /id=textures-core/)
    assert.ok((files['lib/starterAssets.js'] || '').length < 512)
    assert.doesNotMatch(files['lib/starterAssets.js'] || '', /PocketWebGLAssets=\{version:99\}/)
    assert.equal(result.htmlPatched, true)
    assert.match(files['index.html'], /starterAssets\.js/)
    assert.ok(
      files['index.html'].indexOf('starterAssets.js') <
        files['index.html'].indexOf('main.js'),
    )

    const again = await ensureWorkspaceAssetModule(files, 'textures-core')
    assert.equal(again.written, false)
    assert.equal(again.source, 'workspace')
    assert.equal(again.htmlPatched, false)
  })

  it('ensure throws when workspace has no HTML entry', async () => {
    const bodySha = sha(SAMPLE_BODY)
    setBuiltinAssetKitForTests({
      catalog: sampleCatalog(bodySha),
      modules: { 'textures-core': SAMPLE_BODY },
    })
    resetActiveAssetKitCache()
    await assert.rejects(
      () => ensureWorkspaceAssetModule({}, 'textures-core'),
      /无 HTML 入口/,
    )
  })

  it('ensure throws on unknown module id', async () => {
    const bodySha = sha(SAMPLE_BODY)
    setBuiltinAssetKitForTests({
      catalog: sampleCatalog(bodySha),
      modules: { 'textures-core': SAMPLE_BODY },
    })
    resetActiveAssetKitCache()
    await assert.rejects(
      () => ensureWorkspaceAssetModule({}, 'no-such-module'),
      /未知 asset-kit 模块/,
    )
  })

  it('getBuiltinAssetKitPack returns injected test pack', () => {
    const bodySha = sha(SAMPLE_BODY)
    setBuiltinAssetKitForTests({
      catalog: sampleCatalog(bodySha),
      modules: { 'textures-core': SAMPLE_BODY },
    })
    const pack = getBuiltinAssetKitPack()
    assert.equal(pack.catalog.modules[0]?.id, 'textures-core')
  })

  it('cloud-only CC0 meta: builtin false + license; resolve/ensure fail without remote', async () => {
    const cc0Body =
      ';(function(g){g.PocketWebGLCc0Pbr={version:1,list:function(){return []}}})(typeof globalThis!=="undefined"?globalThis:this);\n'
    const cc0Sha = sha(cc0Body)
    const texSha = sha(SAMPLE_BODY)
    const catalog = parseAssetKitCatalog({
      format: ASSET_KIT_FORMAT,
      version: 1,
      packVersion: '2026.08.11.1',
      minAppVersion: '1.0.41',
      modules: [
        {
          id: 'textures-core',
          title: 'Textures',
          global: 'PocketWebGLAssets',
          workspacePath: 'lib/starterAssets.js',
          bytes: Buffer.byteLength(SAMPLE_BODY),
          sha256: texSha,
          file: 'modules/textures-core.js',
          tags: ['3d'],
          builtin: true,
        },
        {
          id: 'cc0-pbr',
          title: 'Poly Haven CC0 PBR',
          global: 'PocketWebGLCc0Pbr',
          workspacePath: 'lib/cc0Pbr.js',
          bytes: Buffer.byteLength(cc0Body),
          sha256: cc0Sha,
          file: 'modules/cc0-pbr.js',
          tags: ['cc0', 'cloud'],
          builtin: false,
          license: 'CC0-1.0',
          sourceUrl: 'https://polyhaven.com/textures',
          attribution: 'Poly Haven',
        },
      ],
    })
    setBuiltinAssetKitForTests({
      catalog,
      modules: { 'textures-core': SAMPLE_BODY },
    })
    resetActiveAssetKitCache()

    const meta = catalog.modules.find((m) => m.id === 'cc0-pbr')
    assert.equal(meta?.builtin, false)
    assert.equal(meta?.license, 'CC0-1.0')
    assert.ok(
      (CLOUD_ONLY_MODULE_IDS as readonly string[]).includes('cc0-pbr'),
    )
    assert.ok(
      (CLOUD_ONLY_MODULE_IDS as readonly string[]).includes('cc0-pbr-nature'),
    )
    assert.ok(
      (CLOUD_ONLY_MODULE_IDS as readonly string[]).includes('cc0-hdri-world'),
    )
    assert.ok(
      (CLOUD_ONLY_MODULE_IDS as readonly string[]).includes('textures-hi'),
    )
    assert.ok(
      (CLOUD_ONLY_MODULE_IDS as readonly string[]).includes('portrait-kit'),
    )
    assert.ok(
      (CLOUD_ONLY_MODULE_IDS as readonly string[]).includes('p3d-studio'),
    )

    await assert.rejects(
      () => resolveAssetKitModuleBody('cc0-pbr'),
      /线上素材包|官方 CC0 包|需联网下载/,
    )

    const offlineFiles: Record<string, string> = {
      'index.html':
        '<!doctype html><html><body><script src="./main.js"></script></body></html>',
    }
    const offline = await ensureWorkspaceAssetModule(offlineFiles, 'cc0-pbr')
    assert.equal(offline.written, true)
    assert.ok(isAssetKitStub(offlineFiles['lib/cc0Pbr.js']))
    assert.doesNotMatch(
      offlineFiles['lib/cc0Pbr.js'] || '',
      /PocketWebGLCc0Pbr/,
    )

    setRemoteModulesForTests({
      'cc0-pbr': { body: cc0Body, sha256: cc0Sha },
    })
    resetActiveAssetKitCache()
    const files: Record<string, string> = {
      'index.html':
        '<!doctype html><html><body><script src="./main.js"></script></body></html>',
    }
    const result = await ensureWorkspaceAssetModule(files, 'cc0-pbr')
    assert.equal(result.written, true)
    assert.equal(result.source, 'remote')
    assert.ok(isAssetKitStub(files['lib/cc0Pbr.js']))
    assert.match(files['lib/cc0Pbr.js'] || '', /id=cc0-pbr/)
    assert.doesNotMatch(files['lib/cc0Pbr.js'] || '', /PocketWebGLCc0Pbr=\{version:1/)
  })
})

describe('webgl core on-device pack', () => {
  it('SPA builtin pack has catalog meta but no core bodies', () => {
    resetBuiltinAssetKitForTests()
    const pack = getBuiltinAssetKitPack()
    for (const id of BUILTIN_CORE_MODULE_IDS) {
      const meta = pack.catalog.modules.find((m) => m.id === id)
      assert.ok(meta)
      assert.equal(meta?.builtin, false)
      assert.equal(pack.modules[id], undefined)
    }
  })

  it('native virtual URL stays on appassets origin', async () => {
    const { nativeWebglCoreModuleUrl, WEBGL_CORE_ONDEVICE_PACK_ID } =
      await import('./webglCorePack.ts')
    assert.equal(WEBGL_CORE_ONDEVICE_PACK_ID, 'webgl-core-ondevice')
    assert.match(
      nativeWebglCoreModuleUrl('textures-core'),
      /^https:\/\/appassets\.androidplatform\.net\/ondevice-asset-kits\/webgl-core\/textures-core\.js$/,
    )
  })
})

describe('hosted fat kit paths', () => {
  it('maps workspace paths to CloudBase module URLs and matches mjs ids', async () => {
    const {
      HOSTED_ASSET_KIT_IDS,
      HOSTED_ASSET_KIT_WORKSPACE,
      hostedScriptSrcForWorkspacePath,
    } = await import('./hosted.ts')
    const mjs = await import('../../../scripts/lib/hosted-asset-kit-bodies.mjs')
    assert.deepEqual(
      [...HOSTED_ASSET_KIT_IDS].sort(),
      [...mjs.HOSTED_ASSET_KIT_IDS].sort(),
    )
    assert.equal(hostedScriptSrcForWorkspacePath('lib/cc0Pbr.js'), null)
    assert.equal(hostedScriptSrcForWorkspacePath('lib/starterAssets.js'), null)
    assert.equal(mjs.hostedModuleUrl('cc0-pbr', ''), '')
    assert.equal(
      HOSTED_ASSET_KIT_WORKSPACE['textures-hi'],
      'lib/starterAssetsHi.js',
    )
    assert.equal(
      EXTERNAL_ASSET_KIT_WORKSPACE['textures-core'],
      'lib/starterAssets.js',
    )
  })

  it('keeps saved scripts independent of plugin availability', () => {
    const fat = `data:image/png;base64,${'A'.repeat(200_000)}`
    const files = compactExternalAssetKitFiles({
      'lib/cc0Pbr.js': fat,
      'main.js': 'ok',
    })
    assert.equal(files['lib/cc0Pbr.js'], fat)
    assert.equal(files['main.js'], 'ok')
  })
})

it('does not reintroduce unsupported CC0 modules from cached catalogs', () => {
  const builtin = sampleCatalog(sha(SAMPLE_BODY))
  const remote = { ...builtin, modules: [{ ...builtin.modules[0]!, id: 'cc0-retired' }] }
  assert.deepEqual(mergeAssetKitCatalogs(builtin, remote).modules, builtin.modules)
})
