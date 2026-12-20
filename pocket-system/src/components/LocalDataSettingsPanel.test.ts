import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, it } from 'node:test'

const here = dirname(fileURLToPath(import.meta.url))
const src = readFileSync(join(here, 'LocalDataSettingsPanel.tsx'), 'utf8')

describe('LocalDataSettingsPanel', () => {
  it('shows formatUserBackupProgress and keeps errors on the page', () => {
    assert.match(src, /formatUserBackupProgress/)
    assert.match(src, /onProgress: report/)
    assert.match(src, /BackupCatalogPanel/)
    assert.match(src, /filterBackupDoc/)
    assert.match(src, /importItems/)
    assert.match(src, /await openBinaryBackup\(file\)/)
    assert.match(src, /bundle\.select\(selected\)/)
    assert.match(src, /await saveBinaryBackup\(backupFileName\(\), build, report\)/)
    assert.match(src, /settings\.localData\.retiredBackup/)
    assert.match(src, /settings\.localData\.restoreCatalogConfirm/)
    assert.match(src, /runRestore\(await bundle\.select\(selected\)\)/)
    assert.doesNotMatch(src, /await runRestore\(doc\)/)
    assert.match(src, /<Notice>\{status\}<\/Notice>/)
    assert.match(src, /<Notice tone="error">\{localError\}<\/Notice>/)
    assert.match(src, /busyLabel=\{status \|\| undefined\}/)
    assert.match(src, /workLockRef/)
    assert.match(src, /setStatus\(''\)/)
  })
})
