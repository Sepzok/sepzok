#!/usr/bin/env node
/**
 * Embed anime-breath PNG layers + demo.anime.breath bundle for PocketActor2D.
 * Run: node scripts/generate-anime-breath-sample.mjs
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { execSync } from 'node:child_process'

const __dirname = dirname(fileURLToPath(import.meta.url))
const ASSET_DIR = join(__dirname, '../src/lib/presets/actor2d-shared/anime-breath')
const OUT = join(__dirname, '../src/lib/presets/webgl-shared/actor2dAnimeBreath.generated.js')
const CROP_SCRIPT = join(__dirname, 'crop-anime-breath-head.py')

function runHeadCrop() {
  const line = execSync(`python3 ${JSON.stringify(CROP_SCRIPT)}`, { encoding: 'utf8' }).trim()
  const [height] = line.split(/\s+/).map(Number)
  return height
}

const LAYER_FILES = {
  'textures/jeans.png': 'layer_jeans.png',
  'textures/torso_neutral.png': 'layer_torso_neutral.png',
  'textures/torso_inhale.png': 'layer_torso_inhale.png',
  'textures/torso_exhale.png': 'layer_torso_exhale.png',
  'textures/arms.png': 'layer_arms.png',
  'textures/head.png': 'layer_head_crop.png',
}

function pngDataUrl(name) {
  const buf = readFileSync(join(ASSET_DIR, name))
  return 'data:image/png;base64,' + buf.toString('base64')
}

const textures = {}
for (const [key, file] of Object.entries(LAYER_FILES)) {
  textures[key] = pngDataUrl(file)
}

const W = 512
const H = 768

const HEAD_H = runHeadCrop()
const neckWorldY = H / 2 - HEAD_H

const bones = [
  { id: 'root', parent: null, x: 0, y: 0, rotation: 0 },
  { id: 'breath', parent: 'root', x: 0, y: 0, rotation: 0 },
  { id: 'head', parent: 'breath', x: 0, y: neckWorldY, rotation: 0 },
]

const plane = (id, bone, tex, depth, width = W, height = H, originX = 0.5, originY = 0.5) => ({
  id,
  bone,
  texture: tex,
  width,
  height,
  originX,
  originY,
  depth,
})

const parts = [
  plane('jeans', 'root', 'textures/jeans.png', 0),
  plane('torsoNeutral', 'breath', 'textures/torso_neutral.png', 1),
  plane('torsoInhale', 'breath', 'textures/torso_inhale.png', 2),
  plane('torsoExhale', 'breath', 'textures/torso_exhale.png', 3),
  plane('arms', 'breath', 'textures/arms.png', 4),
  {
    ...plane('head', 'head', 'textures/head.png', 5, W, HEAD_H, 0.5, 1),
    mesh: headGridMesh(),
  },
]

const identityWarp = [
  [0, 0],
  [1, 0],
  [0, 1],
  [1, 1],
]
const seedLookXNeg = [
  [-0.02, 0.03],
  [0.78, 0.05],
  [0, 1],
  [1, 1],
]
const seedLookXPos = [
  [0.22, 0.05],
  [1.02, 0.03],
  [0, 1],
  [1, 1],
]
const seedLookYNeg = [
  [0.04, 0.16],
  [0.96, 0.16],
  [0, 1],
  [1, 1],
]
const seedLookYPos = [
  [0.02, -0.1],
  [0.98, -0.1],
  [0, 1],
  [1, 1],
]
const seedNod = [
  [0.05, 0.18],
  [0.95, 0.18],
  [0.01, 1.02],
  [0.99, 1.02],
]

function deformerKeyform(value, points) {
  return { value, bones: {}, verts: {}, deformers: { face: { points } } }
}

function headGridMesh() {
  const cols = 4
  const rows = 4
  const weights = []
  for (let i = 0; i < (cols + 1) * (rows + 1); i++) weights.push([{ bone: 'head', w: 1 }])
  return { enabled: true, cols, rows, weights }
}

const params = {
  AngleX: {
    min: -10,
    max: 10,
    default: 0,
    role: 'lookX',
    bind: [{ bone: 'head', prop: 'x', scale: 0.18 }],
    keyforms: [
      deformerKeyform(-10, seedLookXNeg),
      deformerKeyform(0, identityWarp),
      deformerKeyform(10, seedLookXPos),
    ],
  },
  AngleY: {
    min: -8,
    max: 8,
    default: 0,
    role: 'lookY',
    bind: [{ bone: 'head', prop: 'y', scale: 0.12 }],
    keyforms: [
      deformerKeyform(-8, seedLookYNeg),
      deformerKeyform(0, identityWarp),
      deformerKeyform(8, seedLookYPos),
    ],
  },
  nod: {
    min: 0,
    max: 1,
    default: 0,
    bind: [],
    keyforms: [deformerKeyform(0, identityWarp), deformerKeyform(1, seedNod)],
  },
  TorsoNeutral: {
    min: 0,
    max: 1,
    default: 1,
    bind: [{ part: 'torsoNeutral', prop: 'scale.y', scale: 1 }],
  },
  TorsoInhale: {
    min: 0,
    max: 1,
    default: 0,
    bind: [{ part: 'torsoInhale', prop: 'scale.y', scale: 1 }],
  },
  TorsoExhale: {
    min: 0,
    max: 1,
    default: 0,
    bind: [{ part: 'torsoExhale', prop: 'scale.y', scale: 1 }],
  },
}

const motions = {
  idle: {
    format: 'pocket-2d-motion',
    version: 1,
    label: '待机',
    duration: 4,
    loop: true,
    tracks: [
      {
        target: 'bone',
        id: 'breath',
        prop: 'y',
        keys: [
          [0, 0],
          [1, 2.5],
          [2, 0],
          [3, -1.2],
          [4, 0],
        ],
      },
      {
        target: 'bone',
        id: 'head',
        prop: 'y',
        keys: [
          [0, 0],
          [1, 1.2],
          [2, 0],
          [3, -0.6],
          [4, 0],
        ],
      },
      {
        target: 'param',
        id: 'TorsoNeutral',
        keys: [
          [0, 0.15],
          [1, 0],
          [2, 1],
          [3, 0.2],
          [4, 0.15],
        ],
      },
      {
        target: 'param',
        id: 'TorsoInhale',
        keys: [
          [0, 0],
          [1, 0],
          [2, 1],
          [3, 0],
          [4, 0],
        ],
      },
      {
        target: 'param',
        id: 'TorsoExhale',
        keys: [
          [0, 0.85],
          [1, 0],
          [2, 0],
          [3, 0.8],
          [4, 0.85],
        ],
      },
    ],
  },
  tap: {
    format: 'pocket-2d-motion',
    version: 1,
    label: '点头',
    duration: 0.8,
    loop: false,
    tracks: [
      {
        target: 'param',
        id: 'nod',
        keys: [
          [0, 0],
          [0.22, 1],
          [0.8, 0],
        ],
      },
    ],
  },
}

const hitareas = {
  areas: [
    { id: 'head', part: 'head' },
    { id: 'body', part: 'torsoNeutral' },
  ],
}

const bundle = {
  manifest: {
    format: 'sepzap-2d-actor',
    version: 1,
    name: '方块机器人 · 呼吸',
    meshLevel: 'grid',
    tapRole: 'tap',
    canvas: { width: W, height: H },
  },
  rig: { bones, parts },
  params,
  hitareas,
  motions,
  deformers: [
    {
      id: 'face',
      type: 'warp',
      cols: 1,
      rows: 1,
      points: identityWarp,
      targets: ['head'],
    },
  ],
  textures,
}

const starterState = {
  name: '方块机器人 · 呼吸',
  canvas: { width: W, height: H },
  layers: [
    { id: 'jeans', label: '牛仔裤', dataUrl: textures['textures/jeans.png'], width: W, height: H, order: 0 },
    { id: 'torso_neutral', label: '躯干·中性', dataUrl: textures['textures/torso_neutral.png'], width: W, height: H, order: 1 },
    { id: 'torso_inhale', label: '躯干·吸气', dataUrl: textures['textures/torso_inhale.png'], width: W, height: H, order: 2 },
    { id: 'torso_exhale', label: '躯干·呼气', dataUrl: textures['textures/torso_exhale.png'], width: W, height: H, order: 3 },
    { id: 'arms', label: '手臂', dataUrl: textures['textures/arms.png'], width: W, height: H, order: 4 },
    { id: 'head', label: '头发动态', dataUrl: textures['textures/head.png'], width: W, height: HEAD_H, order: 5 },
  ],
  bones: [
    { id: 'root', parent: null, x: 0, y: 0, rotation: 0 },
    { id: 'breath', parent: 'root', x: 0, y: 0, rotation: 0 },
    { id: 'head', parent: 'breath', x: 0, y: neckWorldY, rotation: 0 },
  ],
  parts: [
    { id: 'jeans', layerId: 'jeans', bone: 'root', width: W, height: H, originX: 0.5, originY: 0.5, depth: 0 },
    { id: 'torsoNeutral', layerId: 'torso_neutral', bone: 'breath', width: W, height: H, originX: 0.5, originY: 0.5, depth: 1 },
    { id: 'torsoInhale', layerId: 'torso_inhale', bone: 'breath', width: W, height: H, originX: 0.5, originY: 0.5, depth: 2 },
    { id: 'torsoExhale', layerId: 'torso_exhale', bone: 'breath', width: W, height: H, originX: 0.5, originY: 0.5, depth: 3 },
    { id: 'arms', layerId: 'arms', bone: 'breath', width: W, height: H, originX: 0.5, originY: 0.5, depth: 4 },
    {
      id: 'head',
      layerId: 'head',
      bone: 'head',
      width: W,
      height: HEAD_H,
      originX: 0.5,
      originY: 1,
      depth: 5,
      mesh: headGridMesh(),
    },
  ],
  params,
  deformers: [
    {
      id: 'face',
      type: 'warp',
      cols: 1,
      rows: 1,
      points: identityWarp,
      targets: ['head'],
    },
  ],
  tapRole: 'tap',
  motions,
  selectedBoneId: 'breath',
  brushBoneId: 'breath',
  nextId: 1,
}

const body =
  '/**\n * AUTO-GENERATED by scripts/generate-anime-breath-sample.mjs — do not hand-edit.\n */\n;(function (global) {\n  var BUNDLE = ' +
  JSON.stringify(bundle, null, 2) +
  '\n  var STARTER = ' +
  JSON.stringify(starterState, null, 2) +
  '\n\n  global.PocketActor2DAnimeBreath = {\n    bundleId: \'demo.anime.breath\',\n    getBundle: function () { return BUNDLE },\n    getStarterState: function () { return JSON.parse(JSON.stringify(STARTER)) },\n  }\n\n  function patchSamples() {\n    if (!global.PocketActor2DSamples) return\n    var origGet = global.PocketActor2DSamples.get\n    var origList = global.PocketActor2DSamples.list\n    global.PocketActor2DSamples.get = function (id) {\n      if (id === \'demo.anime.breath\') return BUNDLE\n      return origGet(id)\n    }\n    global.PocketActor2DSamples.list = function () {\n      var base = origList()\n      return base.indexOf(\'demo.anime.breath\') >= 0 ? base : base.concat([\'demo.anime.breath\'])\n    }\n  }\n  patchSamples()\n})(typeof globalThis !== \'undefined\' ? globalThis : typeof self !== \'undefined\' ? self : self)\n'

writeFileSync(OUT, body)
console.log('wrote', OUT, '(' + Math.round(body.length / 1024) + ' KB)')
