import type { AssetKitModuleMeta } from './types.ts'

const sources: Record<string, () => Promise<string>> = {
  'textures-core': async () => (await import('../presets/webgl-shared/starterAssets.js?raw')).default,
  'sfx-core': async () => (await import('../presets/webgl-shared/sfxAssets.js?raw')).default,
  'character-kit': async () => (await import('../presets/webgl-shared/characterKitBundle.ts')).characterKitJs,
  'actor2d-core': async () => [
    (await import('../presets/webgl-shared/actor2dSample.generated.js?raw')).default,
    (await import('../presets/webgl-shared/actor2dPose.js?raw')).default,
    (await import('../presets/webgl-shared/actor2dCore.js?raw')).default,
  ].join('\n'),
  'props-kit': async () => (await import('../presets/webgl-shared/propsKit.js?raw')).default,
  'env-kit': async () => (await import('../presets/webgl-shared/envKit.js?raw')).default,
  'enemy-kit': async () => (await import('../presets/webgl-shared/enemyKit.js?raw')).default,
  'bgm-kit': async () => (await import('../presets/webgl-shared/bgmKit.js?raw')).default,
}

export async function readLocalModule(meta: AssetKitModuleMeta) {
  let body: string
  if (Object.prototype.hasOwnProperty.call(sources, meta.id)) {
    body = await sources[meta.id]!()
  } else {
    if (!/^[a-f0-9]{64}$/.test(meta.sha256)) throw new Error('Invalid asset digest')
    const response = await fetch(new URL('./asset-plugins/' + meta.sha256 + '.txt', document.baseURI), { redirect: 'error' })
    if (!response.ok) throw new Error('Missing local asset plugin: ' + meta.id)
    body = await response.text()
  }
  const data = new TextEncoder().encode(body)
  const bytes = await crypto.subtle.digest('SHA-256', data)
  const hash = Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2, '0')).join('')
  if (data.length !== meta.bytes || hash !== meta.sha256) throw new Error('Invalid local asset: ' + meta.id)
  return { body, sha256: hash, source: 'builtin' as const }
}

// Restore only canonical stubs. Preserve edited files, unknown versions and
// unavailable modules so a configured legacy host can still serve them.
export async function hydrateLocalReferences<T extends { files: Record<string, string> }>(app: T): Promise<T> {
  if (!app.files || !Object.values(app.files).some(s => typeof s === 'string' && s.startsWith('/* sepzap-asset-kit:'))) return app
  const { getBuiltinAssetKitPack } = await import('./builtin.ts')
  const { formatAssetKitStub, parseAssetKitStub } = await import('./stub.ts')
  let result = app
  for (const meta of getBuiltinAssetKitPack().catalog.modules) {
    const raw = app.files[meta.workspacePath]
    if (!raw) continue
    const stub = parseAssetKitStub(raw)
    if (!stub || stub.id !== meta.id || raw.trim() !== formatAssetKitStub(stub).trim()) continue
    if (stub.sha256 !== 'unknown' && stub.sha256 !== meta.sha256) continue
    const { body } = await readLocalModule(meta)
    if (result === app) result = { ...app, files: { ...app.files } }
    result.files[meta.workspacePath] = body
  }
  return result
}
