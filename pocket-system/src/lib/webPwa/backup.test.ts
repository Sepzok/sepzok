import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  WEB_PWA_BACKUP_INTERVAL_MS,
  buildWebPwaBackup,
  parseWebPwaBackup,
  serializeWebPwaBackup,
  shouldShowBackupReminder,
} from './backup.ts'
import { WEB_PWA_BACKUP_FORMAT, WEB_PWA_LAST_BACKUP_AT_KEY } from './constants.ts'

describe('webPwa backup', () => {
  it('locks the default reminder interval at 7 days', () => {
    assert.equal(WEB_PWA_BACKUP_INTERVAL_MS, 7 * 24 * 60 * 60 * 1000)
  })

  it('round-trips exportable storage and skips runtime keys', () => {
    const payload = buildWebPwaBackup({
      storage: {
        'my-app-notes': 'hello',
        [WEB_PWA_LAST_BACKUP_AT_KEY]: '99',
      },
      packageKey: 'sepzok.user.demo',
      appName: '笔记',
      now: 1_700_000_000_000,
    })
    assert.equal(payload.format, WEB_PWA_BACKUP_FORMAT)
    assert.deepEqual(payload.storage, { 'my-app-notes': 'hello' })
    const again = parseWebPwaBackup(JSON.parse(serializeWebPwaBackup(payload)))
    assert.ok(again)
    assert.deepEqual(again.storage, { 'my-app-notes': 'hello' })
    assert.equal(again.packageKey, 'sepzok.user.demo')
  })

  it('shows reminder when never backed up and data exists', () => {
    assert.equal(
      shouldShowBackupReminder({
        lastBackupAt: null,
        snoozeDay: null,
        hasBackupableData: true,
        everHadBackupableData: true,
        now: 1_000,
      }),
      true,
    )
  })

  it('hides reminder inside the interval after a successful export', () => {
    const now = 10_000_000
    assert.equal(
      shouldShowBackupReminder({
        lastBackupAt: now - 1000,
        snoozeDay: null,
        hasBackupableData: true,
        everHadBackupableData: true,
        now,
      }),
      false,
    )
  })

  it('shows reminder after the interval elapses', () => {
    const now = WEB_PWA_BACKUP_INTERVAL_MS + 5_000
    assert.equal(
      shouldShowBackupReminder({
        lastBackupAt: 1_000,
        snoozeDay: null,
        hasBackupableData: true,
        everHadBackupableData: true,
        now,
      }),
      true,
    )
  })

  it('respects snooze for the calendar day', () => {
    const now = Date.UTC(2026, 8, 30, 12, 0, 0)
    assert.equal(
      shouldShowBackupReminder({
        lastBackupAt: null,
        snoozeDay: '2026-09-30',
        hasBackupableData: true,
        everHadBackupableData: true,
        now,
      }),
      false,
    )
  })

  it('does not nag empty apps', () => {
    assert.equal(
      shouldShowBackupReminder({
        lastBackupAt: null,
        snoozeDay: null,
        hasBackupableData: false,
        everHadBackupableData: false,
        now: 1,
      }),
      false,
    )
  })
})
