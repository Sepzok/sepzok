/** sepzap-2d-actor bundle parse / validate (host + tests). */

export type Actor2dMeshLevel = 'none' | 'grid'

export type Actor2dBundle = {
  manifest: {
    format: 'sepzap-2d-actor'
    version: 1
    name: string
    meshLevel: Actor2dMeshLevel
    canvas: { width: number; height: number }
    tapRole?: string
  }
  rig: {
    bones: Array<{
      id: string
      parent: string | null
      x: number
      y: number
      rotation: number
    }>
    parts: Array<{
      id: string
      bone: string
      texture: string
      width: number
      height: number
      originX: number
      originY: number
      depth: number
      cutout?: Array<[number, number]>
      clip?: { mask: string }
      mesh?: {
        cols?: number
        rows?: number
        verts?: Array<[number, number]>
        indices?: number[]
        uvs?: Array<[number, number]>
        weights?: Array<Array<{ bone: string; w: number }>>
      }
    }>
  }
  params: Record<
    string,
    {
      min?: number
      max?: number
      default?: number
      role?: string
      bind: Array<{
        bone?: string
        part?: string
        prop: string
        scale?: number
      }>
      keyforms?: Array<{
        value: number
        bones?: Record<string, Record<string, number>>
        verts?: Record<string, Array<[number, number]>>
        deformers?: Record<string, { points: Array<[number, number]> }>
      }>
    }
  >
  hitareas: { areas: Array<{ id: string; part: string }> }
  motions: Record<
    string,
    {
      format: 'pocket-2d-motion'
      version: 1
      label?: string
      duration: number
      loop: boolean
      tracks: Array<{
        target: 'param' | 'bone'
        id: string
        prop?: string
        keys: Array<[number, number]>
      }>
    }
  >
  expressions?: Array<{ id: string; fade?: number; params: Record<string, number> }>
  physics?: {
    groups: Array<{
      id: string
      input?: { param?: string; bone?: string; prop?: string }
      output?: { param?: string; bone?: string; prop?: string }
      nodes: Array<{
        id?: string
        stiffness?: number
        length?: number
        damping?: number
        mass?: number
      }>
    }>
  }
  lip?: {
    visemes: Record<string, Record<string, number>>
    map?: Record<string, string>
  }
  deformers?: Array<{
    id: string
    type: 'warp' | 'rotate'
    cols?: number
    rows?: number
    points?: Array<[number, number]>
    center?: [number, number]
    angle?: number
    targets?: string[]
  }>
  tapRole?: string
  textures: Record<string, string>
}

export function parseActor2dBundle(raw: string): Actor2dBundle {
  let data: unknown
  try {
    data = JSON.parse(raw)
  } catch {
    throw new Error('不是合法的 JSON')
  }
  return validateActor2dBundle(data)
}

export function validateActor2dBundle(data: unknown): Actor2dBundle {
  if (!data || typeof data !== 'object') {
    throw new Error('sepzap-2d-actor 包无效')
  }
  const b = data as Actor2dBundle
  const m = b.manifest
  if (!m || m.format !== 'sepzap-2d-actor' || m.version !== 1) {
    throw new Error('需要 manifest.format=sepzap-2d-actor version=1')
  }
  const level = m.meshLevel ?? 'none'
  if (level !== 'none' && level !== 'grid') {
    throw new Error(`未知 meshLevel「${String(m.meshLevel)}」`)
  }
  if (!b.rig?.bones?.length || !b.rig?.parts?.length) {
    throw new Error('rig.bones / rig.parts 不能为空')
  }
  if (!b.textures || typeof b.textures !== 'object') {
    throw new Error('textures 缺失')
  }
  const boneIds = new Set(b.rig.bones.map((bone) => bone.id))
  let gridParts = 0
  for (const part of b.rig.parts) {
    if (!b.textures[part.texture]) {
      throw new Error(`缺少贴图 ${part.texture}`)
    }
    if (part.cutout) {
      if (!Array.isArray(part.cutout) || part.cutout.length < 3 || part.cutout.length > 24) {
        throw new Error(`part「${part.id}」cutout 须为 3..24 个点`)
      }
      for (const pt of part.cutout) {
        if (!Array.isArray(pt) || pt.length < 2) {
          throw new Error(`part「${part.id}」cutout 点无效`)
        }
        const u = Number(pt[0])
        const v = Number(pt[1])
        if (!Number.isFinite(u) || !Number.isFinite(v) || u < 0 || u > 1 || v < 0 || v > 1) {
          throw new Error(`part「${part.id}」cutout 点须在 0..1`)
        }
      }
    }
    if (!part.mesh) continue
    const freeVerts = Array.isArray(part.mesh.verts) ? part.mesh.verts.length : 0
    if (freeVerts >= 3) {
      gridParts++
      if (part.mesh.weights && part.mesh.weights.length !== freeVerts) {
        throw new Error(`part「${part.id}」mesh.weights 长度应为 ${freeVerts}`)
      }
      continue
    }
    const cols = part.mesh.cols | 0
    const rows = part.mesh.rows | 0
    if (cols < 1 || rows < 1 || cols > 32 || rows > 32) {
      throw new Error(`part「${part.id}」mesh.cols/rows 须在 1..32`)
    }
    gridParts++
    if (part.mesh.weights) {
      const expect = (cols + 1) * (rows + 1)
      if (part.mesh.weights.length !== expect) {
        throw new Error(`part「${part.id}」mesh.weights 长度应为 ${expect}`)
      }
      for (const row of part.mesh.weights) {
        for (const entry of row) {
          if (!boneIds.has(entry.bone)) {
            throw new Error(`part「${part.id}」mesh.weights 引用未知 bone「${entry.bone}」`)
          }
        }
      }
    } else if (!boneIds.has(part.bone)) {
      throw new Error(`part「${part.id}」绑定未知 bone`)
    }
  }
  if (level === 'grid' && gridParts < 1) {
    throw new Error('meshLevel=grid 需要至少一个带 mesh.cols/rows 的 part')
  }
  return b
}

export function serializeActor2dBundle(bundle: Actor2dBundle): string {
  validateActor2dBundle(bundle)
  return JSON.stringify(bundle, null, 2)
}
