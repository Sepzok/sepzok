import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, describe, it } from 'node:test'
import {
  LEGACY_STORE_ADOPTED_MARKER,
  adoptLegacySessionStore,
  findLegacySessionStore,
  legacySessionStoreCandidates,
} from '../scripts/lib/adopt-legacy-session-store.mjs'

/** @type {string[]} */
const temps = []

function tmpDir(label) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), `adopt-legacy-${label}-`))
  temps.push(dir)
  return dir
}

function writeLegacy(home) {
  const legacy = path.join(home, '.dsh-session-data', 'root')
  fs.mkdirSync(path.join(legacy, 'projects', 'space-a'), { recursive: true })
  fs.writeFileSync(
    path.join(legacy, 'spaces.json'),
    JSON.stringify({
      spaces: [{ id: 'space-a', title: 'A', path: '/a' }],
    }),
    'utf8',
  )
  fs.writeFileSync(
    path.join(legacy, 'projects', 'space-a', 'ir.module.module.json'),
    JSON.stringify({
      rows: [
        { id: 'base', state: 'installed' },
        { id: 'flowdoc', state: 'installed' },
      ],
    }),
    'utf8',
  )
  return legacy
}

afterEach(() => {
  while (temps.length) {
    const dir = temps.pop()
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

describe('adoptLegacySessionStore', () => {
  it('lists sepzok-data and ~/.dsh-session-data/root as legacy candidates', () => {
    const home = tmpDir('home')
    assert.deepEqual(legacySessionStoreCandidates(home), [
      path.join(home, 'Library', 'Application Support', 'sepzok-data', '.dsh-session-data'),
      path.join(home, '.dsh-session-data', 'root'),
    ])
  })

  it('finds legacy only when spaces.json + projects exist', () => {
    const home = tmpDir('home-empty')
    assert.equal(findLegacySessionStore(legacySessionStoreCandidates(home)), null)
    const legacy = writeLegacy(home)
    assert.equal(findLegacySessionStore(legacySessionStoreCandidates(home)), legacy)
  })

  it('adopts into an empty product store', () => {
    const home = tmpDir('home-adopt')
    const legacy = writeLegacy(home)
    const storePath = path.join(tmpDir('product'), '.dsh-session-data')
    const result = adoptLegacySessionStore({ storePath, home })
    assert.equal(result.action, 'adopted')
    assert.equal(result.from, legacy)
    assert.ok(fs.existsSync(path.join(storePath, 'spaces.json')))
    assert.ok(fs.existsSync(path.join(storePath, LEGACY_STORE_ADOPTED_MARKER)))
    const mods = JSON.parse(
      fs.readFileSync(
        path.join(storePath, 'projects', 'space-a', 'ir.module.module.json'),
        'utf8',
      ),
    )
    assert.deepEqual(
      mods.rows.map((r) => r.id),
      ['base', 'flowdoc'],
    )
  })

  it('does not overwrite when product already has spaces.json', () => {
    const home = tmpDir('home-skip')
    writeLegacy(home)
    const storePath = path.join(tmpDir('product-thin'), '.dsh-session-data')
    fs.mkdirSync(path.join(storePath, 'projects'), { recursive: true })
    fs.writeFileSync(
      path.join(storePath, 'spaces.json'),
      JSON.stringify({ spaces: [{ id: 'thin', title: 'thin' }] }),
      'utf8',
    )
    const result = adoptLegacySessionStore({ storePath, home })
    assert.equal(result.action, 'skipped')
    assert.equal(result.reason, 'product_has_spaces')
    const spaces = JSON.parse(fs.readFileSync(path.join(storePath, 'spaces.json'), 'utf8'))
    assert.equal(spaces.spaces[0].id, 'thin')
  })

  it('force replaces a thin product store and keeps a backup', () => {
    const home = tmpDir('home-force')
    writeLegacy(home)
    const storePath = path.join(tmpDir('product-force'), '.dsh-session-data')
    fs.mkdirSync(path.join(storePath, 'projects', 'thin'), { recursive: true })
    fs.writeFileSync(
      path.join(storePath, 'spaces.json'),
      JSON.stringify({ spaces: [{ id: 'thin', title: 'thin' }] }),
      'utf8',
    )
    fs.writeFileSync(path.join(storePath, 'projects', 'thin', 'marker.txt'), 'thin', 'utf8')
    const result = adoptLegacySessionStore({
      storePath,
      home,
      force: true,
      now: () => new Date('2026-11-14T12:00:00.000Z'),
    })
    assert.equal(result.action, 'forced')
    assert.ok(result.backup)
    assert.ok(fs.existsSync(result.backup))
    assert.ok(
      fs.existsSync(path.join(result.backup, 'projects', 'thin', 'marker.txt')),
    )
    const spaces = JSON.parse(fs.readFileSync(path.join(storePath, 'spaces.json'), 'utf8'))
    assert.equal(spaces.spaces[0].id, 'space-a')
    assert.ok(!fs.existsSync(path.join(storePath, 'projects', 'thin')))
  })
})
