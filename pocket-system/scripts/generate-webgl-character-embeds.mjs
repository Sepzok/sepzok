#!/usr/bin/env node
/**
 * Generate characterEmbeds.generated.js — compact skinned humanoid glTF JSON
 * for PocketWebGLCharacter source:'embedded' (low|medium|high).
 * Bind-pose translations match characterKit.js; inverseBindMatrices are required
 * (identity IBM + translated bones explodes limbs).
 * No relative .glb — buffers are data:application/octet-stream;base64.
 */
import { writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const OUT = join(
  ROOT,
  'src/lib/presets/webgl-shared/characterEmbeds.generated.js',
)

const QUALITIES = {
  low: { radial: 7, name: 'low' },
  medium: { radial: 11, name: 'medium' },
  high: { radial: 16, name: 'high' },
}

const SKIN = [0.91, 0.77, 0.66]
const CLOTH = [0.85, 0.94, 0.91]
const CLOTH_DARK = [0.72, 0.82, 0.8]
const PANTS = [0.28, 0.32, 0.38]
const BOOTS = [0.14, 0.16, 0.2]
const GLOVE = [0.82, 0.72, 0.64]

function concatBuf(parts) {
  const total = parts.reduce((n, p) => n + p.byteLength, 0)
  const out = new Uint8Array(total)
  let o = 0
  for (const p of parts) {
    out.set(new Uint8Array(p.buffer, p.byteOffset, p.byteLength), o)
    o += p.byteLength
  }
  return out
}

function toB64(u8) {
  return Buffer.from(u8).toString('base64')
}

function pad4(n) {
  return (4 - (n % 4)) % 4
}

/** Unit cylinder along Y, centered, height 1, radius 0.5 */
function cylMesh(radial, rTop, rBot, h) {
  const segs = Math.max(4, radial)
  const pos = []
  const nor = []
  const uv = []
  const idx = []
  const rings = 2
  for (let yi = 0; yi < rings; yi++) {
    const v = yi
    const y = (v - 0.5) * h
    const r = rTop + (rBot - rTop) * v
    for (let i = 0; i <= segs; i++) {
      const u = i / segs
      const a = u * Math.PI * 2
      const x = Math.cos(a) * r
      const z = Math.sin(a) * r
      pos.push(x, y, z)
      const nl = Math.hypot(x, z) || 1
      nor.push(x / nl, 0, z / nl)
      uv.push(u, v)
    }
  }
  const stride = segs + 1
  for (let i = 0; i < segs; i++) {
    const a = i
    const b = i + 1
    const c = i + stride
    const d = i + 1 + stride
    idx.push(a, c, b, b, c, d)
  }
  const topCenter = pos.length / 3
  pos.push(0, h / 2, 0)
  nor.push(0, 1, 0)
  uv.push(0.5, 1)
  const botCenter = pos.length / 3
  pos.push(0, -h / 2, 0)
  nor.push(0, -1, 0)
  uv.push(0.5, 0)
  for (let i = 0; i < segs; i++) {
    idx.push(topCenter, i, i + 1)
    const base = stride
    idx.push(botCenter, base + i + 1, base + i)
  }
  return {
    pos: new Float32Array(pos),
    nor: new Float32Array(nor),
    uv: new Float32Array(uv),
    idx: new Uint16Array(idx),
  }
}

function sphereMesh(radial, r) {
  const w = Math.max(6, radial)
  const h = Math.max(4, Math.floor(radial * 0.75))
  const pos = []
  const nor = []
  const uv = []
  const idx = []
  for (let y = 0; y <= h; y++) {
    const v = y / h
    const phi = v * Math.PI
    for (let x = 0; x <= w; x++) {
      const u = x / w
      const theta = u * Math.PI * 2
      const sx = Math.sin(phi) * Math.cos(theta) * r
      const sy = Math.cos(phi) * r
      const sz = Math.sin(phi) * Math.sin(theta) * r
      pos.push(sx, sy, sz)
      nor.push(sx / r, sy / r, sz / r)
      uv.push(u, v)
    }
  }
  const stride = w + 1
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const a = y * stride + x
      const b = a + 1
      const c = a + stride
      const d = c + 1
      idx.push(a, c, b, b, c, d)
    }
  }
  return {
    pos: new Float32Array(pos),
    nor: new Float32Array(nor),
    uv: new Float32Array(uv),
    idx: new Uint16Array(idx),
  }
}

function boxMesh(sx, sy, sz) {
  const hx = sx / 2
  const hy = sy / 2
  const hz = sz / 2
  const faces = [
    { n: [0, 0, 1], v: [[-hx, -hy, hz], [hx, -hy, hz], [hx, hy, hz], [-hx, hy, hz]] },
    { n: [0, 0, -1], v: [[hx, -hy, -hz], [-hx, -hy, -hz], [-hx, hy, -hz], [hx, hy, -hz]] },
    { n: [0, 1, 0], v: [[-hx, hy, hz], [hx, hy, hz], [hx, hy, -hz], [-hx, hy, -hz]] },
    { n: [0, -1, 0], v: [[-hx, -hy, -hz], [hx, -hy, -hz], [hx, -hy, hz], [-hx, -hy, hz]] },
    { n: [1, 0, 0], v: [[hx, -hy, hz], [hx, -hy, -hz], [hx, hy, -hz], [hx, hy, hz]] },
    { n: [-1, 0, 0], v: [[-hx, -hy, -hz], [-hx, -hy, hz], [-hx, hy, hz], [-hx, hy, -hz]] },
  ]
  const pos = []
  const nor = []
  const uv = []
  const idx = []
  let base = 0
  for (const f of faces) {
    for (const p of f.v) {
      pos.push(p[0], p[1], p[2])
      nor.push(f.n[0], f.n[1], f.n[2])
    }
    uv.push(0, 0, 1, 0, 1, 1, 0, 1)
    idx.push(base, base + 1, base + 2, base, base + 2, base + 3)
    base += 4
  }
  return {
    pos: new Float32Array(pos),
    nor: new Float32Array(nor),
    uv: new Float32Array(uv),
    idx: new Uint16Array(idx),
  }
}

function transformMesh(mesh, tx, ty, tz, sx, sy, sz, rotZ) {
  const cz = Math.cos(rotZ || 0)
  const szn = Math.sin(rotZ || 0)
  const pos = new Float32Array(mesh.pos.length)
  const nor = new Float32Array(mesh.nor.length)
  for (let i = 0; i < mesh.pos.length; i += 3) {
    let x = mesh.pos[i] * sx
    let y = mesh.pos[i + 1] * sy
    let z = mesh.pos[i + 2] * sz
    const xr = x * cz - y * szn
    const yr = x * szn + y * cz
    pos[i] = xr + tx
    pos[i + 1] = yr + ty
    pos[i + 2] = z + tz
    let nx = mesh.nor[i]
    let ny = mesh.nor[i + 1]
    let nz = mesh.nor[i + 2]
    const nxr = nx * cz - ny * szn
    const nyr = nx * szn + ny * cz
    nor[i] = nxr
    nor[i + 1] = nyr
    nor[i + 2] = nz
  }
  return { pos, nor, uv: mesh.uv, idx: mesh.idx }
}

function skinAll(mesh, boneIndex, rgb) {
  const n = mesh.pos.length / 3
  const skinIndex = new Uint16Array(n * 4)
  const skinWeight = new Float32Array(n * 4)
  const color = new Float32Array(n * 4)
  for (let i = 0; i < n; i++) {
    skinIndex[i * 4] = boneIndex
    skinWeight[i * 4] = 1
    const ny = mesh.nor[i * 3 + 1]
    const y = mesh.pos[i * 3 + 1]
    const ao = Math.min(1, Math.max(0.5, 0.62 + 0.28 * Math.max(0, ny) + 0.12 * Math.min(1, y / 1.65)))
    color[i * 4] = rgb[0] * ao
    color[i * 4 + 1] = rgb[1] * ao
    color[i * 4 + 2] = rgb[2] * ao
    color[i * 4 + 3] = 1
  }
  return { ...mesh, skinIndex, skinWeight, color }
}

function mergeMeshes(parts) {
  const pos = []
  const nor = []
  const uv = []
  const color = []
  const skinIndex = []
  const skinWeight = []
  const idx = []
  let base = 0
  for (const m of parts) {
    for (let i = 0; i < m.pos.length; i++) pos.push(m.pos[i])
    for (let i = 0; i < m.nor.length; i++) nor.push(m.nor[i])
    for (let i = 0; i < m.uv.length; i++) uv.push(m.uv[i])
    for (let i = 0; i < m.color.length; i++) color.push(m.color[i])
    for (let i = 0; i < m.skinIndex.length; i++) skinIndex.push(m.skinIndex[i])
    for (let i = 0; i < m.skinWeight.length; i++) skinWeight.push(m.skinWeight[i])
    for (let i = 0; i < m.idx.length; i++) idx.push(m.idx[i] + base)
    base += m.pos.length / 3
  }
  return {
    pos: new Float32Array(pos),
    nor: new Float32Array(nor),
    uv: new Float32Array(uv),
    color: new Float32Array(color),
    skinIndex: new Uint16Array(skinIndex),
    skinWeight: new Float32Array(skinWeight),
    idx: new Uint16Array(idx),
  }
}

function buildHumanoid(radial) {
  const parts = []
  const add = (mesh, bx, by, bz, sx, sy, sz, bone, rgb, rotZ) => {
    parts.push(
      skinAll(transformMesh(mesh, bx, by, bz, sx, sy, sz, rotZ), bone, rgb),
    )
  }
  const cyl = (rt, rb, h) => cylMesh(radial, rt, rb, h)
  const sph = (r) => sphereMesh(radial, r)

  add(sph(0.15), 0, 0.92, 0, 1, 0.85, 1.05, 0, PANTS)
  add(sph(0.075), -0.11, 0.88, 0, 1, 1, 1, 0, PANTS)
  add(sph(0.075), 0.11, 0.88, 0, 1, 1, 1, 0, PANTS)
  add(cyl(0.125, 0.15, 0.2), 0, 1.05, 0, 1, 1, 1, 1, CLOTH)
  add(cyl(0.175, 0.135, 0.28), 0, 1.22, 0, 1, 1, 1, 2, CLOTH)
  add(sph(0.165), 0, 1.3, 0.03, 1, 0.85, 0.95, 2, CLOTH)
  add(cyl(0.195, 0.155, 0.32), 0, 1.18, 0.015, 1, 1, 1, 2, CLOTH_DARK)
  add(sph(0.085), -0.2, 1.28, 0, 1, 1, 1, 2, CLOTH)
  add(sph(0.085), 0.2, 1.28, 0, 1, 1, 1, 2, CLOTH)
  add(cyl(0.048, 0.056, 0.09), 0, 1.44, 0, 1, 1, 1, 3, SKIN)
  add(sph(0.132), 0, 1.56, 0.01, 1, 1, 1, 4, SKIN)

  add(cyl(0.085, 0.076, 0.36), -0.12, 0.7, 0, 1, 1, 1, 5, PANTS)
  add(sph(0.068), -0.12, 0.52, 0.01, 1, 1, 1, 5, PANTS)
  add(cyl(0.071, 0.057, 0.34), -0.12, 0.36, 0, 1, 1, 1, 6, PANTS)
  add(sph(0.072), -0.12, 0.1, 0.05, 1, 1, 1, 7, BOOTS)
  add(boxMesh(0.11, 0.055, 0.18), -0.12, 0.045, 0.09, 1, 1, 1, 7, BOOTS)

  add(cyl(0.085, 0.076, 0.36), 0.12, 0.7, 0, 1, 1, 1, 8, PANTS)
  add(sph(0.068), 0.12, 0.52, 0.01, 1, 1, 1, 8, PANTS)
  add(cyl(0.071, 0.057, 0.34), 0.12, 0.36, 0, 1, 1, 1, 9, PANTS)
  add(sph(0.072), 0.12, 0.1, 0.05, 1, 1, 1, 10, BOOTS)
  add(boxMesh(0.11, 0.055, 0.18), 0.12, 0.045, 0.09, 1, 1, 1, 10, BOOTS)

  add(cyl(0.065, 0.056, 0.3), -0.32, 1.22, 0, 1, 1, 1, 11, CLOTH, Math.PI / 2)
  add(sph(0.052), -0.46, 1.22, 0, 1, 1, 1, 11, CLOTH)
  add(cyl(0.055, 0.048, 0.26), -0.6, 1.22, 0, 1, 1, 1, 12, GLOVE, Math.PI / 2)
  add(boxMesh(0.09, 0.045, 0.07), -0.8, 1.22, 0.015, 1, 1, 1, 13, SKIN)

  add(cyl(0.065, 0.056, 0.3), 0.32, 1.22, 0, 1, 1, 1, 14, CLOTH, -Math.PI / 2)
  add(sph(0.052), 0.46, 1.22, 0, 1, 1, 1, 14, CLOTH)
  add(cyl(0.055, 0.048, 0.26), 0.6, 1.22, 0, 1, 1, 1, 15, GLOVE, -Math.PI / 2)
  add(boxMesh(0.09, 0.045, 0.07), 0.8, 1.22, 0.015, 1, 1, 1, 16, SKIN)

  return mergeMeshes(parts)
}

function jointDefs() {
  return [
    { name: 'Hips', translation: [0, 0.9, 0], children: [1, 5, 8], parent: -1 },
    { name: 'Spine', translation: [0, 0.22, 0], children: [2], parent: 0 },
    { name: 'Chest', translation: [0, 0.22, 0], children: [3, 11, 14], parent: 1 },
    { name: 'Neck', translation: [0, 0.18, 0], children: [4], parent: 2 },
    { name: 'Head', translation: [0, 0.16, 0], parent: 3 },
    { name: 'L_UpLeg', translation: [-0.12, 0, 0], children: [6], parent: 0 },
    { name: 'L_Leg', translation: [0, -0.38, 0], children: [7], parent: 5 },
    { name: 'L_Foot', translation: [0, -0.36, 0.06], parent: 6 },
    { name: 'R_UpLeg', translation: [0.12, 0, 0], children: [9], parent: 0 },
    { name: 'R_Leg', translation: [0, -0.38, 0], children: [10], parent: 8 },
    { name: 'R_Foot', translation: [0, -0.36, 0.06], parent: 9 },
    { name: 'L_Arm', translation: [-0.28, 0.12, 0], children: [12], parent: 2 },
    { name: 'L_ForeArm', translation: [-0.28, 0, 0], children: [13], parent: 11 },
    { name: 'L_Hand', translation: [-0.22, 0, 0], parent: 12 },
    { name: 'R_Arm', translation: [0.28, 0.12, 0], children: [15], parent: 2 },
    { name: 'R_ForeArm', translation: [0.28, 0, 0], children: [16], parent: 14 },
    { name: 'R_Hand', translation: [0.22, 0, 0], parent: 15 },
  ]
}

function worldTranslation(joints, index) {
  let x = 0
  let y = 0
  let z = 0
  let cur = index
  const seen = new Set()
  while (cur >= 0 && !seen.has(cur)) {
    seen.add(cur)
    const t = joints[cur].translation || [0, 0, 0]
    x += t[0]
    y += t[1]
    z += t[2]
    cur = joints[cur].parent
  }
  return [x, y, z]
}

function buildIbm(joints) {
  const out = new Float32Array(joints.length * 16)
  for (let i = 0; i < joints.length; i++) {
    const [wx, wy, wz] = worldTranslation(joints, i)
    const o = i * 16
    out[o] = 1
    out[o + 5] = 1
    out[o + 10] = 1
    out[o + 12] = -wx
    out[o + 13] = -wy
    out[o + 14] = -wz
    out[o + 15] = 1
  }
  return out
}

function buildGltf(quality) {
  const cfg = QUALITIES[quality]
  const mesh = buildHumanoid(cfg.radial)
  const joints = jointDefs()
  const ibm = buildIbm(joints)

  const chunks = [
    mesh.pos,
    mesh.nor,
    mesh.uv,
    mesh.color,
    mesh.skinIndex,
    mesh.skinWeight,
    mesh.idx,
    ibm,
  ]
  const padded = []
  const offsets = []
  let cursor = 0
  for (const c of chunks) {
    const pad = pad4(cursor)
    cursor += pad
    offsets.push(cursor)
    padded.push(new Uint8Array(pad), c)
    cursor += c.byteLength
  }
  const bin = concatBuf(padded)

  const nodes = [{ name: 'HeroMesh', mesh: 0, skin: 0, children: [1] }]
  for (let i = 0; i < joints.length; i++) {
    const j = joints[i]
    const node = { name: j.name, translation: j.translation }
    if (j.children) node.children = j.children.map((c) => c + 1)
    nodes.push(node)
  }

  let minX = Infinity
  let minY = Infinity
  let minZ = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  let maxZ = -Infinity
  for (let i = 0; i < mesh.pos.length; i += 3) {
    minX = Math.min(minX, mesh.pos[i])
    minY = Math.min(minY, mesh.pos[i + 1])
    minZ = Math.min(minZ, mesh.pos[i + 2])
    maxX = Math.max(maxX, mesh.pos[i])
    maxY = Math.max(maxY, mesh.pos[i + 1])
    maxZ = Math.max(maxZ, mesh.pos[i + 2])
  }

  const accessor = (type, compType, count, byteOffset, extra) => {
    const a = {
      bufferView: 0,
      byteOffset,
      componentType: compType,
      count,
      type,
    }
    if (extra) Object.assign(a, extra)
    return a
  }

  return {
    asset: {
      version: '2.0',
      generator: 'pocket-character-embeds-' + quality,
    },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes,
    meshes: [
      {
        primitives: [
          {
            attributes: {
              POSITION: 1,
              NORMAL: 2,
              TEXCOORD_0: 3,
              COLOR_0: 4,
              JOINTS_0: 5,
              WEIGHTS_0: 6,
            },
            indices: 0,
            material: 0,
          },
        ],
      },
    ],
    materials: [
      {
        name: 'HeroBody',
        pbrMetallicRoughness: {
          baseColorFactor: [1, 1, 1, 1],
          metallicFactor: 0.12,
          roughnessFactor: 0.48,
        },
      },
    ],
    skins: [
      {
        name: 'HeroSkin',
        joints: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17],
        inverseBindMatrices: 7,
      },
    ],
    accessors: [
      accessor('SCALAR', 5123, mesh.idx.length, offsets[6]),
      accessor('VEC3', 5126, mesh.pos.length / 3, offsets[0], {
        max: [maxX, maxY, maxZ],
        min: [minX, minY, minZ],
      }),
      accessor('VEC3', 5126, mesh.nor.length / 3, offsets[1]),
      accessor('VEC2', 5126, mesh.uv.length / 2, offsets[2]),
      accessor('VEC4', 5126, mesh.color.length / 4, offsets[3]),
      accessor('VEC4', 5123, mesh.skinIndex.length / 4, offsets[4]),
      accessor('VEC4', 5126, mesh.skinWeight.length / 4, offsets[5]),
      accessor('MAT4', 5126, joints.length, offsets[7]),
    ],
    bufferViews: [
      {
        buffer: 0,
        byteOffset: 0,
        byteLength: bin.byteLength,
      },
    ],
    buffers: [
      {
        byteLength: bin.byteLength,
        uri: 'data:application/octet-stream;base64,' + toB64(bin),
      },
    ],
  }
}

const embeds = {
  low: buildGltf('low'),
  medium: buildGltf('medium'),
  high: buildGltf('high'),
}

const body = `/**
 * AUTO-GENERATED by scripts/generate-webgl-character-embeds.mjs — do not hand-edit.
 * Embedded glTF JSON for PocketWebGLCharacter source:'embedded'.
 */
;(function (global) {
  global.PocketWebGLCharacterEmbeds = ${JSON.stringify(embeds)};
})(typeof globalThis !== 'undefined' ? globalThis : this);
`

writeFileSync(OUT, body, 'utf8')
const kb = Math.round(Buffer.byteLength(body) / 1024)
console.log(`Wrote ${OUT} (~${kb} KB embeds)`)
if (Buffer.byteLength(body) > 850 * 1024) {
  console.error('FAIL: character embeds exceed 850KB soft budget')
  process.exit(1)
}
