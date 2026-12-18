import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import { isP2aImportFile } from './identity.ts'
import {
  actor2dBundleFromPlayerApp,
  actor2dExportFilename,
  actor2dPackageKey,
  actor2dPlayerAppFromBundle,
  isActor2dPlayerApp,
} from './install.ts'
import { type Actor2dBundle } from './package.ts'

const here = path.dirname(fileURLToPath(import.meta.url))

describe('actor2d library install wiring', () => {
  it('detects .p2a import files by name or mime', () => {
    assert.equal(isP2aImportFile('hero.p2a.json'), true)
    assert.equal(isP2aImportFile('hero.p2a'), true)
    assert.equal(isP2aImportFile('x.bin', 'application/vnd.sepzap-2d-actor+json'), true)
    assert.equal(isP2aImportFile('app.sepzok.json'), false)
  })

  it('Discover import hooks actor2d install', () => {
    const discover = readFileSync(path.join(here, '../../views/DiscoverView.tsx'), 'utf8')
    assert.match(discover, /isP2aImportFile/)
    assert.match(discover, /installActor2dAsset/)
    assert.match(discover, /parseActor2dBundle/)
    assert.match(discover, /\.p2a\.json/)
  })

  it('builds player app from bundle', () => {
    const bundle: Actor2dBundle = {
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
    const app = actor2dPlayerAppFromBundle(bundle)
    assert.equal(app.description, '2D 角色')
    assert.equal(app.entry, 'index.html')
    assert.ok(app.files['assets/actor.bundle.json']?.includes('sepzap-2d-actor'))
    assert.ok(app.files['main.js']?.includes('actor.bundle.json'))
    assert.ok(app.files['lib/three.min.js'])
    assert.ok(app.files['lib/actor2dCore.js']?.includes('PocketActor2D'))
    assert.equal(app.files['lib/actor2dSample.js'], undefined)
    assert.equal(app.files['lib/actor2dAnimeBreath.js'], undefined)
    assert.doesNotMatch(app.files['index.html'] || '', /actor2dSample/)
    assert.doesNotMatch(app.files['index.html'] || '', /actor2dAnimeBreath/)
    assert.doesNotMatch(app.files['index.html'] || '', /btnSample|btnMesh/)
    assert.ok(isActor2dPlayerApp(app))
    const key = actor2dPackageKey(bundle.manifest.name, 'abc123')
    assert.match(key, /^pocket-actor2d\.bundle:/)
    const round = actor2dBundleFromPlayerApp(app)
    assert.equal(round.manifest.name, bundle.manifest.name)
    assert.match(actor2dExportFilename('我的角色'), /\.p2a\.json$/)
  })

  it('host install module does not import official player samples', () => {
    const installSrc = readFileSync(path.join(here, 'install.ts'), 'utf8')
    assert.doesNotMatch(installSrc, /actor2dPlayerApp\.ts/)
    assert.doesNotMatch(installSrc, /actor2dStudioApp\.ts/)
    assert.doesNotMatch(installSrc, /actor2dAnimeBreath/)
    assert.doesNotMatch(installSrc, /actor2dSample/)
    assert.match(installSrc, /actor2dPlayerRuntime/)
  })

  it('Library export hooks actor2d bundle export', () => {
    const library = readFileSync(path.join(here, '../../views/LibraryView.tsx'), 'utf8')
    const discover = readFileSync(path.join(here, '../../views/DiscoverView.tsx'), 'utf8')
    assert.match(library, /isActor2dPlayerApp/)
    assert.match(library, /actor2dBundleFromPlayerApp/)
    assert.match(library, /actor2dExported/)
    assert.match(discover, /parseActor2dBundle\(text\)/)
  })
})
