import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import test from 'node:test'
import {
  LEGACY_IDS_FILE,
  legacyIdEntries,
  legacyIdErrors,
  legacyIdsDriftErrors,
  renderLegacyIds,
} from './legacy-ids.mjs'

function tempRoot(catalogIds = []) {
  const dir = mkdtempSync(join(tmpdir(), 'legacy-ids-'))
  const catalog = join(dir, 'src/lib/officialTemplates/catalog.ts')
  mkdirSync(dirname(catalog), { recursive: true })
  writeFileSync(
    catalog,
    catalogIds.map((id) => `export const x = [\n  {\n    id: '${id}',\n  },\n]\n`).join(''),
  )
  return dir
}

function plugins(rows) {
  return new Map(rows.map(([id, legacyIds]) => [id, { id, legacyIds }]))
}

test('valid legacy rows flatten sorted and pass', () => {
  const root = tempRoot(['live-skin'])
  try {
    const map = plugins([
      ['plug-a', [{ kind: 'officialTemplate', from: 'old-b', to: 'live-skin' }]],
      ['plug-b', [{ kind: 'officialTemplate', from: 'old-a', to: 'live-skin' }]],
    ])
    assert.deepEqual(legacyIdErrors(map, root), [])
    assert.deepEqual(
      legacyIdEntries(map).map((row) => row.from),
      ['old-a', 'old-b'],
    )
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('rejects bad kind, empty or equal from/to, duplicates, and live from ids', () => {
  const root = tempRoot(['live-skin'])
  try {
    const bad = plugins([
      ['plug-a', [{ kind: 'page', from: 'old', to: 'new' }]],
      ['plug-b', [{ kind: 'officialTemplate', from: '', to: 'new' }]],
      ['plug-c', [{ kind: 'officialTemplate', from: 'same', to: 'same' }]],
      ['plug-d', [{ kind: 'officialTemplate', from: 'dup', to: 'new' }]],
      ['plug-e', [{ kind: 'officialTemplate', from: 'dup', to: 'other' }]],
      ['plug-f', [{ kind: 'officialTemplate', from: 'live-skin', to: 'new' }]],
      ['plug-g', [{ kind: 'hostPlugin', from: 'plug-g', to: 'plug-h' }]],
    ])
    const errors = legacyIdErrors(bad, root).join('\n')
    assert.match(errors, /kind must be one of/)
    assert.match(errors, /from and to must be non-empty/)
    assert.match(errors, /from equals to/)
    assert.match(errors, /duplicates \(officialTemplate, dup\)/)
    assert.match(errors, /from live-skin is still a live officialTemplate id/)
    assert.match(errors, /from plug-g is still a live hostPlugin id/)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('userSkin rows need only non-empty distinct from/to and unique from', () => {
  const root = tempRoot()
  try {
    const ok = plugins([
      ['plug-a', [{ kind: 'userSkin', from: 'user_old_skin', to: 'user_new_skin' }]],
    ])
    assert.deepEqual(legacyIdErrors(ok, root), [])
    const bad = plugins([
      ['plug-a', [{ kind: 'userSkin', from: 'user_same', to: 'user_same' }]],
      ['plug-b', [{ kind: 'userSkin', from: 'user_dup', to: 'user_x' }]],
      ['plug-c', [{ kind: 'userSkin', from: 'user_dup', to: 'user_y' }]],
    ])
    const errors = legacyIdErrors(bad, root).join('\n')
    assert.match(errors, /from equals to/)
    assert.match(errors, /duplicates \(userSkin, user_dup\)/)
    assert.doesNotMatch(errors, /still a live/)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('connectionId and hostApi rows pass without a live-id check', () => {
  const root = tempRoot(['live-skin'])
  try {
    const ok = plugins([
      ['plug-a', [{ kind: 'connectionId', from: 'test-old-conn', to: 'test-new-conn' }]],
      ['plug-b', [{ kind: 'hostApi', from: 'test-old-ns.api', to: 'test-new-ns.api' }]],
    ])
    assert.deepEqual(legacyIdErrors(ok, root), [])
    // A `from` that matches a live plugin id is still allowed for these kinds.
    const sameAsPlugin = plugins([
      ['plug-a', [{ kind: 'connectionId', from: 'plug-a', to: 'test-new-conn' }]],
    ])
    assert.deepEqual(legacyIdErrors(sameAsPlugin, root), [])
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('connectionId and hostApi rows still reject duplicates and empty values', () => {
  const root = tempRoot()
  try {
    const bad = plugins([
      ['plug-a', [{ kind: 'connectionId', from: 'test-dup', to: 'test-x' }]],
      ['plug-b', [{ kind: 'connectionId', from: 'test-dup', to: 'test-y' }]],
      ['plug-c', [{ kind: 'hostApi', from: '', to: 'test-z' }]],
      ['plug-d', [{ kind: 'hostApi', from: 'test-same', to: 'test-same' }]],
    ])
    const errors = legacyIdErrors(bad, root).join('\n')
    assert.match(errors, /duplicates \(connectionId, test-dup\)/)
    assert.match(errors, /from and to must be non-empty/)
    assert.match(errors, /from equals to/)
    assert.doesNotMatch(errors, /still a live/)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('unknown kinds are rejected for the new rows too', () => {
  const root = tempRoot()
  try {
    const bad = plugins([['plug-a', [{ kind: 'appApi', from: 'test-old', to: 'test-new' }]]])
    assert.match(legacyIdErrors(bad, root).join('\n'), /kind must be one of/)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('generated table drift is detected', () => {
  const root = tempRoot()
  try {
    const map = plugins([['plug-a', [{ kind: 'hostPlugin', from: 'old-p', to: 'new-p' }]]])
    assert.deepEqual(legacyIdsDriftErrors(root, map).length, 1)
    const file = join(root, LEGACY_IDS_FILE)
    mkdirSync(dirname(file), { recursive: true })
    writeFileSync(file, renderLegacyIds([]))
    assert.equal(legacyIdsDriftErrors(root, map).length, 1)
    writeFileSync(file, renderLegacyIds(legacyIdEntries(map)))
    assert.deepEqual(legacyIdsDriftErrors(root, map), [])
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})
