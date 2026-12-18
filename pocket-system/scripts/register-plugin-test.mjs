import './register-test-resolve.mjs'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

// pluginRoots discovers siblings of a fixture checkout. Concurrent test files
// must not see each other's half-created or already removed plugin markers.
if (process.env.NODE_TEST_CONTEXT) {
  const dir = mkdtempSync(join(tmpdir(), 'plugin-test-'))
  process.env.TMPDIR = dir
  process.env.TMP = dir
  process.env.TEMP = dir
  process.once('exit', () => rmSync(dir, { recursive: true, force: true }))
}
