import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const STUDIO_DIR = resolve(
  'apps/mobile-shell/android/app/src/main/java/app/sepzok/runtime/studio',
)

function readStudio(name) {
  return readFileSync(resolve(STUDIO_DIR, name), 'utf8')
}

test('StudioWorkingSet exposes allFiles, hasAny, and replaceAll', () => {
  const src = readStudio('StudioWorkingSet.kt')
  assert.match(src, /fun allFiles\(\): Map<String, String>/)
  assert.match(src, /fun hasAny\(\): Boolean/)
  assert.match(src, /fun replaceAll\(next: Map<String, String>\)/)
  assert.match(src, /backend\?\.refresh\(\)/)
})

test('DiskFileBackend implements refresh()', () => {
  const src = readStudio('StudioFileBackend.kt')
  assert.match(src, /fun refresh\(\)/)
  assert.match(src, /override fun refresh\(\)/)
})

test('Gates, contracts, versions, and loop decisions do not read workspace.files directly', () => {
  const guardedFiles = [
    'StudioClassicScriptGate.kt',
    'StudioAgentToolExec.kt',
    'StudioAgentToolFs.kt',
    'StudioHostBridgeContract.kt',
    'StudioAppVersions.kt',
    'StudioAppVersionsRestore.kt',
    'StudioAgentLoopWhile.kt',
    'StudioMinicpmSalvage.kt',
    'StudioAgentCompact.kt',
  ]
  for (const name of guardedFiles) {
    const src = readStudio(name)
    assert.doesNotMatch(
      src,
      /\bworkspace\??\.files\b/,
      `${name} must not read workspace.files directly (hot map drops evicted cold files); use workspace.allFiles() / hasAnyFiles() / replaceAllFiles()`,
    )
  }
})
