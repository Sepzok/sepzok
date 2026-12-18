import assert from 'node:assert/strict'
import { unzipSync, zipSync } from 'fflate'
import { describe, it } from 'node:test'
import { buildBackupZip, listBackupZip, readBackupZipEntry } from './backupBundle.ts'

describe('backupBundle', () => {
  it('lists app names from the manifest without needing a valid app body', async () => {
    const zip = await buildBackupZip({
      apps: [{ appId: 'note', name: '记事', gz: new Uint8Array([1, 2, 3, 4]) }],
      hostGz: new Uint8Array([5, 6]),
    })
    const files = unzipSync(zip)
    const broken = zipSync(
      {
        ...files,
        'apps/0.gz': new Uint8Array([9, 9, 9]),
      },
      { level: 0 },
    )
    const listed = listBackupZip(broken)
    assert.equal(listed.apps[0]?.name, '记事')
    assert.equal(listed.apps[0]?.appId, 'note')
    assert.equal(listed.host?.file, 'host.gz')
    assert.deepEqual(readBackupZipEntry(broken, 'apps/0.gz'), new Uint8Array([9, 9, 9]))
    assert.deepEqual(readBackupZipEntry(broken, 'host.gz'), new Uint8Array([5, 6]))
  })

  it('rejects a whole-package gzip', () => {
    assert.throws(
      () => listBackupZip(new Uint8Array([0x1f, 0x8b, 8, 0])),
      (err: unknown) => (err as { code?: string }).code === 'backup_retired',
    )
  })
})
