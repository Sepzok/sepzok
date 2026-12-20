import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  applyDbMigrationChain,
  applyWorkspaceDbMigrations,
  expectedDbSchema,
  loadDbMigrationRegistry,
  migrationNumberFromDbPath,
} from './appDbMigrate.ts'
import { migrateAppDbOnVfs } from './appDbHost.ts'
import { DB_SCHEMA_FILE } from './runtime/storeContract.ts'
import {
  readDbMeta,
  storeError,
  writeCollectionRows,
} from './durableStore/appObjectStore.ts'
import { MemoryVfs } from './durableStore/memoryVfs.ts'

const UP_2 = `
;(function (root) {
  var g = root || {}
  var registry = g.APP_DB_MIGRATIONS || (g.APP_DB_MIGRATIONS = {})
  registry[2] = {
    up: function (snap) {
      var notes = snap.collections.notes || []
      snap.collections.items = notes.map(function (n) {
        return { id: n.id, text: n.title, done: false }
      })
      delete snap.collections.notes
      return snap
    },
    down: function (snap) {
      var items = snap.collections.items || []
      snap.collections.notes = items.map(function (i) {
        return { id: i.id, title: String(i.text || '') }
      })
      delete snap.collections.items
      return snap
    },
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
`

const SCHEMA_V2 = `{
  "version": 2,
  "collections": {
    "items": {
      "fields": { "text": { "type": "string" }, "done": { "type": "boolean" } }
    }
  }
}`

describe('appDbMigrate', () => {
  it('reads db migration numbers from paths', () => {
    assert.equal(migrationNumberFromDbPath('db-migrations/2.js'), 2)
    assert.equal(migrationNumberFromDbPath('db-migrations/1.js'), null)
  })

  it('upgrades and downgrades collection snapshot', () => {
    const migrations = loadDbMigrationRegistry([UP_2])
    const up = applyDbMigrationChain({
      snapshot: {
        collections: {
          notes: [{ id: 'a', title: '牛奶' }],
        },
      },
      from: 1,
      to: 2,
      migrations,
    })
    assert.deepEqual(up.collections.items, [
      { id: 'a', text: '牛奶', done: false },
    ])
    assert.equal(up.collections.notes, undefined)

    const down = applyDbMigrationChain({
      snapshot: up,
      from: 2,
      to: 1,
      migrations,
    })
    assert.deepEqual(down.collections.notes, [{ id: 'a', title: '牛奶' }])
    assert.equal(down.collections.items, undefined)
  })

  it('refuses downgrade without down and does not wipe', () => {
    const migrations = loadDbMigrationRegistry([
      `;(function (g) {
        g.APP_DB_MIGRATIONS = {
          2: {
            up: function (s) { s.collections.x = []; return s },
            down: null,
          },
        }
      })(typeof globalThis !== 'undefined' ? globalThis : this);`,
    ])
    const snapshot = {
      collections: { keep: [{ id: '1', title: 'yes' }] },
    }
    assert.throws(
      () =>
        applyDbMigrationChain({
          snapshot,
          from: 2,
          to: 1,
          migrations,
        }),
      (err: unknown) => {
        return (
          err instanceof Error &&
          (err as Error & { code?: string }).code ===
            'store_migration_missing_down'
        )
      },
    )
    assert.equal(snapshot.collections.keep?.[0]?.title, 'yes')
  })

  it('applyWorkspaceDbMigrations no-ops without db-schema', () => {
    const snapshot = { collections: { notes: [] } }
    const result = applyWorkspaceDbMigrations(
      { 'index.html': '<p></p>' },
      snapshot,
      1,
    )
    assert.equal(result.changed, false)
    assert.equal(result.snapshot, snapshot)
  })

  it('expectedDbSchema reads db-schema.json version', () => {
    assert.equal(
      expectedDbSchema({
        [DB_SCHEMA_FILE]: SCHEMA_V2,
        'db-migrations/2.js': UP_2,
      }),
      2,
    )
  })

  it('storeError carries migration missing down code', () => {
    const err = storeError('store_migration_missing_down')
    assert.equal(err.code, 'store_migration_missing_down')
  })

  it('migrateAppDbOnVfs persists schemaVersion when already aligned', async () => {
    const vfs = new MemoryVfs()
    const files = {
      [DB_SCHEMA_FILE]:
        '{"version":1,"collections":{"notes":{"fields":{"title":{"type":"string"}}}}}',
    }
    await writeCollectionRows(vfs, 'live1', 'notes', [
      { id: 'n1', title: 'hello' },
    ])
    const result = await migrateAppDbOnVfs(vfs, 'live1', files)
    assert.equal(result.changed, false)
    assert.equal(result.to, 1)
    assert.equal((await readDbMeta(vfs, 'live1')).schemaVersion, 1)
  })
})
