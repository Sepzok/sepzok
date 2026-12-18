import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  DATA_SCHEMA_FILE,
  DATA_SCHEMA_KEY,
  applyMigrationChain,
  applyMigrationsToward,
  applyWorkspaceMigrations,
  clipStorageValue,
  expectedDataSchema,
  formatStorageIndex,
  loadMigrationRegistry,
  migrationNumberFromPath,
  parseDataSchemaManifest,
  readStoredSchema,
} from './appDataMigrate.ts'

const UP_2 = `
;(function (root) {
  var g = root || {}
  var registry = g.APP_MIGRATIONS || (g.APP_MIGRATIONS = {})
  registry[2] = {
    up: function (storage) {
      var notes = []
      try { notes = JSON.parse(storage['app-notes'] || '[]') } catch (e) { notes = [] }
      storage['app-items'] = JSON.stringify(notes.map(function (n) {
        return { text: typeof n === 'string' ? n : String(n && n.text || ''), done: false }
      }))
      delete storage['app-notes']
      return storage
    },
    down: function (storage) {
      var items = []
      try { items = JSON.parse(storage['app-items'] || '[]') } catch (e) { items = [] }
      storage['app-notes'] = JSON.stringify(items.map(function (i) {
        return i && i.text != null ? i.text : String(i || '')
      }))
      delete storage['app-items']
      return storage
    }
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
`

describe('appDataMigrate', () => {
  it('parses manifest and stored schema', () => {
    assert.equal(parseDataSchemaManifest('{"version":2}'), 2)
    assert.equal(parseDataSchemaManifest('{"version":0}'), null)
    assert.equal(readStoredSchema({}), 1)
    assert.equal(readStoredSchema({ [DATA_SCHEMA_KEY]: '3' }), 3)
    assert.equal(readStoredSchema({ __sepzap_data_schema: '2' }), 2)
    assert.equal(readStoredSchema({ __zaoget_data_schema: '3' }), 3)
    assert.equal(readStoredSchema({ __pocket_data_schema: '2' }), 2)
    assert.equal(
      readStoredSchema({ [DATA_SCHEMA_KEY]: '4', __sepzap_data_schema: '2' }),
      4,
    )
    assert.equal(readStoredSchema({ __sepzap_data_schema: '0' }), 1)
  })

  it('does not replay up when only a leftover schema key matches the manifest', () => {
    const files = {
      'data-schema.json': '{"version":2}',
      'migrations/2.js': UP_2,
    }
    const items = JSON.stringify([{ text: '牛奶', done: false }])
    const storage = {
      'app-items': items,
      __sepzap_data_schema: '2',
    }
    const result = applyWorkspaceMigrations(files, storage)
    assert.equal(result.changed, false)
    assert.equal(result.storage['app-items'], items)
    assert.equal(result.storage['app-notes'], undefined)
    const wiped = applyMigrationChain({
      storage,
      from: 1,
      to: 2,
      migrations: loadMigrationRegistry([UP_2]),
    })
    assert.deepEqual(JSON.parse(wiped['app-items'] || 'null'), [])
  })

  it('reads migration numbers from paths', () => {
    assert.equal(migrationNumberFromPath('migrations/2.js'), 2)
    assert.equal(migrationNumberFromPath('migrations/002.js'), 2)
    assert.equal(migrationNumberFromPath('migrations/1.js'), null)
    assert.equal(migrationNumberFromPath('notes.js'), null)
  })

  it('upgrades and downgrades a notes bag', () => {
    const migrations = loadMigrationRegistry([UP_2])
    const up = applyMigrationChain({
      storage: { 'app-notes': JSON.stringify(['买菜']) },
      from: 1,
      to: 2,
      migrations,
    })
    assert.equal(up[DATA_SCHEMA_KEY], '2')
    assert.equal(up['app-notes'], undefined)
    assert.deepEqual(JSON.parse(up['app-items'] || '[]'), [
      { text: '买菜', done: false },
    ])
    const down = applyMigrationChain({
      storage: up,
      from: 2,
      to: 1,
      migrations,
    })
    assert.equal(down[DATA_SCHEMA_KEY], '1')
    assert.equal(down['app-items'], undefined)
    assert.deepEqual(JSON.parse(down['app-notes'] || '[]'), ['买菜'])
  })

  it('refuses downgrade when down is missing and does not wipe', () => {
    const migrations = loadMigrationRegistry([
      `;(function (g) {
        g.APP_MIGRATIONS = { 2: { up: function (s) { s.x = '1'; return s }, down: null } }
      })(typeof globalThis !== 'undefined' ? globalThis : this);`,
    ])
    const storage = { keep: 'yes', [DATA_SCHEMA_KEY]: '2' }
    assert.throws(
      () =>
        applyMigrationChain({
          storage,
          from: 2,
          to: 1,
          migrations,
        }),
      /down/,
    )
    assert.equal(storage.keep, 'yes')
  })

  it('applyWorkspaceMigrations no-ops without schema files', () => {
    const storage = { a: '1' }
    const result = applyWorkspaceMigrations({ 'index.html': '<p></p>' }, storage)
    assert.equal(result.changed, false)
    assert.equal(result.storage, storage)
  })

  it('applyWorkspaceMigrations uses data-schema.json', () => {
    const result = applyWorkspaceMigrations(
      {
        [DATA_SCHEMA_FILE]: '{"version":2}',
        'migrations/2.js': UP_2,
      },
      { 'app-notes': JSON.stringify(['水']) },
    )
    assert.equal(result.changed, true)
    assert.equal(result.from, 1)
    assert.equal(result.to, 2)
    assert.ok(result.storage['app-items'])
  })

  it('expected schema follows the highest migration when manifest is missing', () => {
    assert.equal(
      expectedDataSchema({ 'migrations/2.js': UP_2, 'migrations/3.js': UP_2 }),
      3,
    )
  })

  it('applyMigrationsToward uses live downs to reach an older format', () => {
    const up = applyWorkspaceMigrations(
      {
        [DATA_SCHEMA_FILE]: '{"version":2}',
        'migrations/2.js': UP_2,
      },
      { 'app-notes': JSON.stringify(['水']) },
    )
    const down = applyMigrationsToward(
      {
        [DATA_SCHEMA_FILE]: '{"version":2}',
        'migrations/2.js': UP_2,
      },
      up.storage,
      1,
    )
    assert.equal(down[DATA_SCHEMA_KEY], '1')
    assert.deepEqual(JSON.parse(down['app-notes'] || '[]'), ['水'])
  })

  it('lists keys without values', () => {
    const text = formatStorageIndex({ 'app-notes': '[]', z: 'hi' })
    assert.match(text, /app-notes \(/)
    assert.doesNotMatch(text, /\[\]/)
    assert.match(clipStorageValue('abc'.repeat(4000)).value, /abc/)
    assert.equal(clipStorageValue('abc'.repeat(4000)).truncated, true)
  })
})
