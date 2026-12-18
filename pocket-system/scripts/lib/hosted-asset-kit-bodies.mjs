/**
 * Fat / generated kit bodies live on CloudBase hosting, not in git.
 * SPA/APK does not embed kit bodies for textures-core / sfx-core / character-kit
 * (installed Android: on-device pack; preview: cloud). Fat CC0 kits stay hosted.
 *
 * Generate locally (`npm run asset-kits:build`) or fetch
 * (`npm run asset-kits:fetch`).
 */
/** module id → webgl-shared source filename (gitignored fat bodies) */
export const HOSTED_ASSET_KIT_BODIES = {
  'textures-hi': 'starterAssetsHi.js',
  'vfx-kit': 'vfxKit.js',
  'portrait-kit': 'portraitKit.js',
  'cc0-pbr': 'cc0Pbr.js',
  'cc0-hdri': 'cc0Hdri.js',
  'cc0-pbr-nature': 'cc0PbrNature.js',
  'cc0-pbr-urban': 'cc0PbrUrban.js',
  'cc0-pbr-interior': 'cc0PbrInterior.js',
  'cc0-pbr-scifi': 'cc0PbrScifi.js',
  'cc0-pbr-fantasy': 'cc0PbrFantasy.js',
  'cc0-pbr-horror': 'cc0PbrHorror.js',
  'cc0-pbr-arid': 'cc0PbrArid.js',
  'cc0-pbr-industrial': 'cc0PbrIndustrial.js',
  'cc0-hdri-world': 'cc0HdriWorld.js',
  'p3d-studio': 'p3dStudio.js',
}

export const HOSTED_ASSET_KIT_IDS = Object.keys(HOSTED_ASSET_KIT_BODIES)

export function isHostedAssetKitId(id) {
  return Object.prototype.hasOwnProperty.call(HOSTED_ASSET_KIT_BODIES, id)
}

export function hostedSharedRel(id) {
  const name = HOSTED_ASSET_KIT_BODIES[id]
  return name ? `src/lib/presets/webgl-shared/${name}` : null
}

export function hostedCloudRel(id) {
  return isHostedAssetKitId(id)
    ? `content/asset-kits/modules/${id}.js`
    : null
}

export function hostedModuleUrl(id, hostBase) {
  const root = String(hostBase || '').trim().replace(/\/$/, '')
  const kit = String(id || '').trim()
  if (!root || !kit) return ''
  return `${root}/asset-kits/modules/${encodeURIComponent(kit)}.js`
}

/** Paths to strip from git (fat bodies + generator inputs). */
export function hostedGitignorePaths() {
  const out = []
  for (const id of HOSTED_ASSET_KIT_IDS) {
    out.push(hostedSharedRel(id))
    out.push(`public/asset-kits/modules/${id}.js`)
  }
  out.push(
    'cloud/',
    'scripts/portrait-src/',
    'third_party/polyhaven-cc0/hdri/',
    'third_party/polyhaven-cc0/pbr/',
    'third_party/polyhaven-cc0-world/hdri/',
    'third_party/polyhaven-cc0-world/pbr/',
  )
  return out
}
