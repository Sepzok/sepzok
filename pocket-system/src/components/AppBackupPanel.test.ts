import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, it } from 'node:test'

const here = dirname(fileURLToPath(import.meta.url))
const src = readFileSync(join(here, 'AppBackupPanel.tsx'), 'utf8')

describe('AppBackupPanel', () => {
  it('keeps backup bands and does not list the retired live library', () => {
    assert.doesNotMatch(src, /settings\.cloud\.backup\.envSection/)
    assert.doesNotMatch(src, /provider\.listApps|provider\.putApp/)
    assert.match(src, /settings\.cloud\.backup\.backupSection/)
    assert.match(src, /data-testid="cloud-cap-library"/)
  })

  it('picks apps through the shared multi-select overlay before packing', () => {
    assert.match(src, /<AppPickOverlay/)
    assert.match(src, /\bmultiple\b/)
    assert.match(src, /defaultSelectedIds=\{[\s\S]*pickApps\.map/)
    assert.match(src, /setPickOpen\(true\)/)
    assert.match(src, /onPick=\{\(apps\) => \{/)
    assert.match(src, /buildUserBackup\(\[app\],/)
    assert.match(src, /cloudUploadBackupObject/)
    assert.match(src, /cloudCreateBackupSnapshot/)
    assert.doesNotMatch(
      src,
      /const apps = await listApps\(\)\s*const doc = await buildUserBackup\(apps/,
    )
    assert.doesNotMatch(src, /buildUserBackup\(await listApps\(\)/)
  })

  it('keeps the picker open and reports formatUserBackupProgress while packing', () => {
    assert.match(src, /formatUserBackupProgress/)
    assert.match(src, /onProgress: report/)
    assert.match(src, /<Notice>\{status\}<\/Notice>/)
    assert.match(src, /<Notice tone="error">\{localError\}<\/Notice>/)
    assert.match(src, /hint=\{status \|\| undefined\}/)
    assert.match(src, /busy=\{uploadPhase !== 'idle'\}/)
    assert.match(src, /lockCancelWhileBusy/)
    assert.match(src, /workLockRef/)
    assert.match(src, /if \(workLockRef\.current\) return/)
    assert.match(src, /setStatus\(''\)/)
    assert.doesNotMatch(src, /setPickOpen\(false\)\s*\n\s*void \(async \(\) =>/)
    assert.doesNotMatch(
      src,
      /onPick=\{\(apps\) => \{\s*setPickOpen\(false\)/,
    )
  })

  it('restores only the catalog selection, not the whole downloaded backup', () => {
    assert.match(src, /BackupCatalogPanel/)
    assert.match(src, /cloudGetBackupSnapshot/)
    assert.match(src, /cloudDownloadBackupObject/)
    assert.match(src, /restoreUserBackup\(\s*mergeBackupDocuments\(docs\),/)
    assert.match(src, /confirmDisabled=\{!restoreRows \|\| restoreSelected\.size === 0\}/)
    assert.match(src, /defaultBackupSelection\(catalog\)/)
    assert.doesNotMatch(src, /restoreUserBackup\(doc,/)
    assert.doesNotMatch(src, /cloudDownloadBackupObject\(id\)/)
  })

  it('shows download and restore progress instead of closing the confirm immediately', () => {
    assert.match(src, /phase: 'download'/)
    assert.match(src, /phase: 'decompress'/)
    assert.match(src, /onProgress: report/)
    assert.match(src, /if \(workLockRef\.current\) return/)
    assert.doesNotMatch(
      src,
      /onConfirm=\{\(\) => \{\s*const id = restoreId\s*setRestoreId\(null\)/,
    )
  })
})
