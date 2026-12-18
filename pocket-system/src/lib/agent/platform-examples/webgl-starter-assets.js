/**
 * Sepzok platform example: WebGL common game asset pack (3D games only)
 * Source of truth for Agent tool read_platform_example id=webgl-starter-assets
 *
 * Prefer list_asset_kits → ensure_asset_module({ id: 'textures-core' })
 * → lib/starterAssets.js → PocketWebGLAssets (version ≥ 2).
 * quality: low|medium|high（默认 medium=现网）。high 需要可选插件
 * ensure_asset_module({ id: 'textures-hi' })（可选素材插件）。
 * 禁 write_file/edit_file/delete_file 该 lib。ensure 写入完整脚本，预览可离线运行。
 * Relative ./tex.png invalid — always url(id, { quality }). Missing id throws.
 * Groups: sky · terrain · material · fx · proto
 * New mats: mat.roof / mat.asphalt / mat.snow (+ normals)
 */
function requireAssets() {
  if (
    typeof PocketWebGLAssets === 'undefined' ||
    typeof PocketWebGLAssets.url !== 'function'
  ) {
    throw new Error('缺少 PocketWebGLAssets：请 ensure_asset_module({ id: "textures-core" })')
  }
  return PocketWebGLAssets
}

function demoListAndLoad() {
  var A = requireAssets()
  var terrain = A.listGroup('terrain')
  var mats = A.listGroup('material')
  var grassUrl = A.url('ground.grass.albedo', { quality: 'medium' })
  var roofUrl = A.url('mat.roof.albedo', { quality: 'medium' })
  // high: ensure textures-hi first, then A.url(id, { quality: 'high' })
  if (typeof THREE === 'undefined') {
    return { terrain: terrain, mats: mats, grassUrl: grassUrl, roofUrl: roofUrl }
  }
  var loader = new THREE.TextureLoader()
  loader.load(grassUrl, function (tex) {
    tex.encoding = THREE.sRGBEncoding
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping
    tex.repeat.set(4, 4)
    void tex
  })
  return { terrain: terrain, mats: mats, grassUrl: grassUrl, roofUrl: roofUrl }
}

void demoListAndLoad
