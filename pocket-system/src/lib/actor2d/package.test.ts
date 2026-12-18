import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  parseActor2dBundle,
  serializeActor2dBundle,
  validateActor2dBundle,
  type Actor2dBundle,
} from './package.ts'
import { isP2aImportFile } from './identity.ts'

const here = dirname(fileURLToPath(import.meta.url))

function minimalBundle(): Actor2dBundle {
  return {
    manifest: {
      format: 'sepzap-2d-actor',
      version: 1,
      name: 'Test',
      meshLevel: 'none',
      canvas: { width: 256, height: 256 },
    },
    rig: {
      bones: [{ id: 'root', parent: null, x: 0, y: 0, rotation: 0 }],
      parts: [
        {
          id: 'body',
          bone: 'root',
          texture: 'textures/body.png',
          width: 64,
          height: 64,
          originX: 0.5,
          originY: 0.5,
          depth: 0,
        },
      ],
    },
    params: {},
    hitareas: { areas: [{ id: 'body', part: 'body' }] },
    motions: {
      idle: {
        format: 'pocket-2d-motion',
        version: 1,
        duration: 1,
        loop: true,
        tracks: [],
      },
    },
    textures: {
      'textures/body.png': 'data:image/png;base64,AA==',
    },
  }
}

describe('actor2d package', () => {
  it('detects .p2a import files', () => {
    assert.equal(isP2aImportFile('hero.p2a.json'), true)
    assert.equal(isP2aImportFile('hero.p2a'), true)
    assert.equal(isP2aImportFile('x.bin', 'application/vnd.sepzap-2d-actor+json'), true)
    assert.equal(isP2aImportFile('app.sepzok.json'), false)
  })

  it('validates and round-trips Level A bundle', () => {
    const bundle = minimalBundle()
    const json = serializeActor2dBundle(bundle)
    const parsed = parseActor2dBundle(json)
    assert.equal(parsed.manifest.meshLevel, 'none')
    assert.equal(parsed.rig.parts[0]?.texture, 'textures/body.png')
  })

  it('validates Level B grid bundle with mesh weights', () => {
    const grid = minimalBundle()
    grid.manifest.meshLevel = 'grid'
    grid.rig.parts[0]!.mesh = {
      cols: 2,
      rows: 2,
      weights: Array(9).fill([{ bone: 'root', w: 1 }]),
    }
    validateActor2dBundle(grid)
  })

  it('rejects grid meshLevel without mesh parts', () => {
    const grid = minimalBundle()
    grid.manifest.meshLevel = 'grid'
    assert.throws(() => validateActor2dBundle(grid), /meshLevel=grid/)
  })

  it('validates part cutout polygon', () => {
    const bundle = minimalBundle()
    bundle.rig.parts[0]!.cutout = [
      [0.2, 0.1],
      [0.8, 0.1],
      [0.8, 0.9],
      [0.2, 0.9],
    ]
    validateActor2dBundle(bundle)
  })

  it('rejects cutout with too few points', () => {
    const bundle = minimalBundle()
    bundle.rig.parts[0]!.cutout = [[0, 0], [1, 0]]
    assert.throws(() => validateActor2dBundle(bundle), /cutout/)
  })

  it('rejects wrong weights length on grid part', () => {
    const grid = minimalBundle()
    grid.manifest.meshLevel = 'grid'
    grid.rig.parts[0]!.mesh = {
      cols: 2,
      rows: 2,
      weights: [[{ bone: 'root', w: 1 }]],
    }
    assert.throws(() => validateActor2dBundle(grid), /weights/)
  })
})

describe('actor2d studio pack helper', () => {
  it('exports meshLevel from grid parts in stateToBundle', () => {
    const packSrc = readFileSync(
      join(here, '../presets/actor2d-studio/lib/p2aPack.js'),
      'utf8',
    )
    assert.match(packSrc, /hasGridParts/)
    assert.match(packSrc, /paintMeshWeights/)
    assert.match(packSrc, /normalizeCutout/)
    assert.match(packSrc, /stateToBundle/)
  })
})
