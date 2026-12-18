import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { coverageErrors } from './check-source-coverage.mjs'
import { uncoveredSource } from './lib/source-roots.mjs'

function repoWith(files) {
  const dir = mkdtempSync(join(tmpdir(), 'source-coverage-'))
  execFileSync('git', ['init', '-q'], { cwd: dir })
  for (const rel of files) {
    const full = join(dir, rel)
    mkdirSync(join(full, '..'), { recursive: true })
    writeFileSync(full, 'export {}\n')
  }
  execFileSync('git', ['add', '-A'], { cwd: dir })
  return dir
}

test('a source file outside the shared roots is uncovered', () => {
  assert.deepEqual(uncoveredSource(['plugins/alarm-exact/web/index.ts', 'notes.md']), [])
  assert.deepEqual(uncoveredSource(['extra/orphan.ts']), ['extra/orphan.ts'])
})

test('a new source directory fails the coverage check', () => {
  const covered = repoWith(['src/ok.ts', 'plugins/example/web/index.ts'])
  assert.deepEqual(coverageErrors(covered), [])
  const orphan = repoWith(['src/ok.ts', 'extra/orphan.ts'])
  assert.deepEqual(coverageErrors(orphan), ['extra/orphan.ts is outside the shared source roots'])
})

test('shared guards cover export overlays without exempting unrelated oss sources', () => {
  const outside = ['oss/else.mjs', 'oss/overlay-old/lib/tool.mjs']
  assert.deepEqual(uncoveredSource([
    'oss/overlay/packages/plugin-tools/channel-catalog.mjs',
    'oss/overlay/packages/plugin-tools/lib/apple-pods.mjs',
    ...outside,
  ]), outside)
})
