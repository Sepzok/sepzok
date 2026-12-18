#!/usr/bin/env node
/**
 * Generate actor2dSample.generated.js — demo.hero + demo.hero.grid for PocketActor2D.
 * Run: node scripts/generate-actor2d-sample.mjs
 */
import { writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const OUT = join(__dirname, '../src/lib/presets/webgl-shared/actor2dSample.generated.js')

function svgDataUrl(w, h, fill) {
  const svg =
    '<svg xmlns="http://www.w3.org/2000/svg" width="' +
    w +
    '" height="' +
    h +
    '"><rect width="' +
    w +
    '" height="' +
    h +
    '" rx="' +
    Math.min(w, h) * 0.15 +
    '" fill="' +
    fill +
    '"/></svg>'
  return 'data:image/svg+xml,' + encodeURIComponent(svg)
}

const textures = {
  'textures/body.png': svgDataUrl(120, 150, '#7ec8e3'),
  'textures/head.png': svgDataUrl(96, 96, '#f5c99a'),
  'textures/arm.png': svgDataUrl(40, 90, '#f5c99a'),
  'textures/eye.png': svgDataUrl(24, 24, '#2a2a2a'),
  'textures/mouth.png': svgDataUrl(36, 18, '#c45c5c'),
}

const bones = [
  { id: 'root', parent: null, x: 0, y: 0, rotation: 0 },
  { id: 'body', parent: 'root', x: 0, y: -30, rotation: 0 },
  { id: 'head', parent: 'body', x: 0, y: 95, rotation: 0 },
  { id: 'armL', parent: 'body', x: -70, y: 50, rotation: 0 },
  { id: 'armR', parent: 'body', x: 70, y: 50, rotation: 0 },
  { id: 'eyeL', parent: 'head', x: -18, y: 10, rotation: 0 },
  { id: 'eyeR', parent: 'head', x: 18, y: 10, rotation: 0 },
  { id: 'mouth', parent: 'head', x: 0, y: -18, rotation: 0 },
]

const planeParts = [
  {
    id: 'body',
    bone: 'body',
    texture: 'textures/body.png',
    width: 120,
    height: 150,
    originX: 0.5,
    originY: 0.35,
    depth: 0,
  },
  {
    id: 'armL',
    bone: 'armL',
    texture: 'textures/arm.png',
    width: 40,
    height: 90,
    originX: 0.5,
    originY: 0.2,
    depth: 1,
  },
  {
    id: 'armR',
    bone: 'armR',
    texture: 'textures/arm.png',
    width: 40,
    height: 90,
    originX: 0.5,
    originY: 0.2,
    depth: 1,
  },
  {
    id: 'head',
    bone: 'head',
    texture: 'textures/head.png',
    width: 96,
    height: 96,
    originX: 0.5,
    originY: 0.5,
    depth: 2,
  },
  {
    id: 'eyeL',
    bone: 'eyeL',
    texture: 'textures/eye.png',
    width: 24,
    height: 24,
    originX: 0.5,
    originY: 0.5,
    depth: 3,
  },
  {
    id: 'eyeR',
    bone: 'eyeR',
    texture: 'textures/eye.png',
    width: 24,
    height: 24,
    originX: 0.5,
    originY: 0.5,
    depth: 3,
  },
  {
    id: 'mouth',
    bone: 'mouth',
    texture: 'textures/mouth.png',
    width: 36,
    height: 18,
    originX: 0.5,
    originY: 0.5,
    depth: 3,
  },
]

function headNeckWeights(cols, rows) {
  const weights = []
  for (let ry = 0; ry <= rows; ry++) {
    for (let cx = 0; cx <= cols; cx++) {
      const t = ry / rows
      if (t >= 0.82) {
        weights.push([
          { bone: 'head', w: 0.3 },
          { bone: 'body', w: 0.7 },
        ])
      } else if (t >= 0.65) {
        weights.push([
          { bone: 'head', w: 0.62 },
          { bone: 'body', w: 0.38 },
        ])
      } else {
        weights.push([{ bone: 'head', w: 1 }])
      }
    }
  }
  return weights
}

function gridPartsFromPlane() {
  return planeParts.map((part) => {
    const copy = { ...part }
    if (part.id === 'body') {
      copy.mesh = { cols: 4, rows: 5 }
    }
    if (part.id === 'head') {
      copy.mesh = { cols: 6, rows: 6, weights: headNeckWeights(6, 6) }
    }
    return copy
  })
}

const params = {
  AngleX: {
    min: -30,
    max: 30,
    default: 0,
    role: 'lookX',
    bind: [{ bone: 'head', prop: 'rotation.z', scale: 1 }],
  },
  AngleY: {
    min: -25,
    max: 25,
    default: 0,
    role: 'lookY',
    bind: [{ bone: 'head', prop: 'rotation.x', scale: -1 }],
  },
  EyeOpenL: {
    min: 0.05,
    max: 1,
    default: 1,
    bind: [{ part: 'eyeL', prop: 'scale.y', scale: 1 }],
  },
  EyeOpenR: {
    min: 0.05,
    max: 1,
    default: 1,
    bind: [{ part: 'eyeR', prop: 'scale.y', scale: 1 }],
  },
  MouthOpen: {
    min: 0.2,
    max: 1.2,
    default: 1,
    role: 'mouth',
    bind: [{ part: 'mouth', prop: 'scale.y', scale: 1 }],
  },
}

const motions = {
  idle: {
    format: 'pocket-2d-motion',
    version: 1,
    label: '待机',
    duration: 2.4,
    loop: true,
    tracks: [
      {
        target: 'bone',
        id: 'body',
        prop: 'y',
        keys: [
          [0, 0],
          [1.2, 5],
          [2.4, 0],
        ],
      },
      {
        target: 'bone',
        id: 'head',
        prop: 'y',
        keys: [
          [0, 0],
          [1.2, 3],
          [2.4, 0],
        ],
      },
      {
        target: 'param',
        id: 'EyeOpenL',
        keys: [
          [0, 1],
          [1.1, 1],
          [1.15, 0.08],
          [1.25, 1],
          [2.4, 1],
        ],
      },
      {
        target: 'param',
        id: 'EyeOpenR',
        keys: [
          [0, 1],
          [1.1, 1],
          [1.15, 0.08],
          [1.25, 1],
          [2.4, 1],
        ],
      },
    ],
  },
  tap: {
    format: 'pocket-2d-motion',
    version: 1,
    label: '点头',
    duration: 0.9,
    loop: false,
    tracks: [
      {
        target: 'bone',
        id: 'armR',
        prop: 'rotation.z',
        keys: [
          [0, 0],
          [0.25, -55],
          [0.55, -40],
          [0.9, 0],
        ],
      },
      {
        target: 'param',
        id: 'MouthOpen',
        keys: [
          [0, 1],
          [0.2, 1.15],
          [0.9, 1],
        ],
      },
    ],
  },
}

const hitareas = {
  areas: [
    { id: 'head', part: 'head' },
    { id: 'body', part: 'body' },
  ],
}

const bundleA = {
  manifest: {
    format: 'sepzap-2d-actor',
    version: 1,
    name: 'Demo Hero',
    meshLevel: 'none',
    tapRole: 'tap',
    canvas: { width: 512, height: 512 },
  },
  rig: { bones, parts: planeParts },
  params,
  hitareas,
  motions,
  textures,
}

const bundleB = {
  manifest: {
    format: 'sepzap-2d-actor',
    version: 1,
    name: 'Demo Hero Grid',
    meshLevel: 'grid',
    tapRole: 'tap',
    canvas: { width: 512, height: 512 },
  },
  rig: { bones, parts: gridPartsFromPlane() },
  params,
  hitareas,
  motions,
  textures,
}

const body =
  '/**\n * AUTO-GENERATED by scripts/generate-actor2d-sample.mjs — do not hand-edit.\n */\n;(function (global) {\n  var SAMPLES = ' +
  JSON.stringify({ 'demo.hero': bundleA, 'demo.hero.grid': bundleB }, null, 2) +
  '\n\n  global.PocketActor2DSamples = {\n    list: function () {\n      return Object.keys(SAMPLES)\n    },\n    get: function (id) {\n      var b = SAMPLES[id]\n      if (!b) {\n        throw new Error(\'PocketActor2D: 未知样例 id「\' + id + \'」\')\n      }\n      return b\n    },\n  }\n})(typeof globalThis !== \'undefined\' ? globalThis : typeof self !== \'undefined\' ? self : self)\n'

writeFileSync(OUT, body)
console.log('wrote', OUT)
