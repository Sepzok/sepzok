import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  applyRecordsToAppStorage,
  filterLinkedRecords,
  mergeStorageRecord,
  recordsFromAppStorage,
  storageRecordId,
} from '../web/storageRecords.ts'
import { encodeBeacon, parseBeacon, OAP_DISCOVER_PORT } from '../web/discover.ts'
import {
  localRecordsFromApps,
  mergeRecordMaps,
  writeBackSyncedStorage,
} from '../web/hostSync.ts'
import { shortCodeFromAnonymousId } from '../web/anonymousLabel.ts'

describe('openApp replica storageRecords', () => {
  it('keys rows by package_key not local app id', () => {
    const rows = recordsFromAppStorage('demo.notes', { title: '甲' }, '2026-01-01T00:00:00.000Z')
    assert.equal(rows[0]!.package_key, 'demo.notes')
    assert.equal(rows[0]!.sync, 'local')
    assert.equal(storageRecordId(rows[0]!), 'demo.notes\u0000title')
    assert.throws(() => recordsFromAppStorage('  ', { a: '1' }, '2026-01-01T00:00:00.000Z'))
  })

  it('newer updated_at wins; same time different value conflicts', () => {
    const local = {
      package_key: 'demo.notes',
      key: 'k',
      value: 'a',
      updated_at: '2026-01-01T00:00:00.000Z',
      deleted_at: null,
      sync: 'linked' as const,
    }
    assert.equal(
      mergeStorageRecord(local, {
        ...local,
        value: 'b',
        updated_at: '2026-01-02T00:00:00.000Z',
      }).record.value,
      'b',
    )
    assert.equal(mergeStorageRecord(local, { ...local, value: 'c' }).action, 'conflict')
  })

  it('applyRecords rebuilds appStorage for one package_key', () => {
    const bag = applyRecordsToAppStorage(
      [
        {
          package_key: 'demo.notes',
          key: 'title',
          value: '同步',
          updated_at: '2026-01-01T00:00:00.000Z',
          deleted_at: null,
          sync: 'linked',
        },
        {
          package_key: 'other.app',
          key: 'title',
          value: 'x',
          updated_at: '2026-01-01T00:00:00.000Z',
          deleted_at: null,
          sync: 'local',
        },
        {
          package_key: 'demo.notes',
          key: 'gone',
          value: '',
          updated_at: '2026-01-01T00:00:00.000Z',
          deleted_at: '2026-01-01T00:00:00.000Z',
          sync: 'linked',
        },
      ],
      'demo.notes',
    )
    assert.deepEqual(bag, { title: '同步' })
  })

  it('filterLinkedRecords drops local-tier rows (wire negative)', () => {
    const rows = [
      ...recordsFromAppStorage('demo.notes', { a: '1' }, 't', 'local'),
      ...recordsFromAppStorage('demo.notes', { b: '2' }, 't', 'linked'),
    ]
    const linked = filterLinkedRecords(rows)
    assert.equal(linked.length, 1)
    assert.equal(linked[0]!.key, 'b')
    assert.ok(!JSON.stringify(linked).includes('"a"'))
  })

  it('discover beacon carries anonymous_id never display_name', () => {
    const text = encodeBeacon('http://127.0.0.1:9', 'anon_abc')
    assert.doesNotMatch(text, /sepzok|随造|display_name/)
    assert.match(text, /anonymous_id/)
    assert.deepEqual(parseBeacon(text), {
      protocol: 'open-app',
      version: 1,
      origin: 'http://127.0.0.1:9',
      anonymous_id: 'anon_abc',
      short_code: '2ZFV',
    })
    assert.equal(OAP_DISCOVER_PORT, 48777)
    assert.equal(shortCodeFromAnonymousId('anon_abc'), '2ZFV')
    const legacy = parseBeacon(
      JSON.stringify({
        protocol: 'open-app',
        version: 1,
        origin: 'http://192.168.1.8:9/',
      }),
    )
    assert.ok(legacy)
    assert.match(legacy!.anonymous_id, /^legacy_[0-9a-f]+$/)
    assert.equal(
      legacy!.anonymous_id,
      parseBeacon(
        JSON.stringify({
          protocol: 'open-app',
          version: 1,
          origin: 'http://192.168.1.8:9',
        }),
      )?.anonymous_id,
    )
  })

  it('hostSync builds package_key rows and merges peer values', () => {
    const local = localRecordsFromApps(
      [{ packageKey: 'demo.notes', appStorage: { title: '手机侧' } }],
      '2026-01-01T00:00:00.000Z',
      'linked',
    )
    const { applied } = mergeRecordMaps(local, [
      {
        package_key: 'demo.notes',
        key: 'title',
        value: 'Mac侧',
        updated_at: '2026-01-02T00:00:00.000Z',
        deleted_at: null,
        sync: 'linked',
      },
    ])
    assert.ok(applied >= 1)
    assert.equal(local.get('demo.notes\u0000title')?.value, 'Mac侧')
  })

  it('writeBackSyncedStorage replaces bags by packageKey not local id', async () => {
    const written = new Map<string, Record<string, string>>()
    const n = await writeBackSyncedStorage({
      byPackage: { 'demo.notes': { title: '对齐后' } },
      apps: [
        { id: 'local-a', packageKey: 'demo.notes' },
        { id: 'local-b', packageKey: 'other.app' },
      ],
      replaceBag: async (appId, bag) => {
        written.set(appId, bag)
      },
    })
    assert.equal(n, 1)
    assert.deepEqual(written.get('local-a'), { title: '对齐后' })
    assert.equal(written.has('local-b'), false)
  })
})
