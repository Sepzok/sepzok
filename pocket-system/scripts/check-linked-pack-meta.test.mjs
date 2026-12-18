import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const script = join(root, 'scripts/check-linked-pack-meta.mjs')

describe('check-linked-pack-meta', () => {
  it('passes on current tree', () => {
    const r = spawnSync(process.execPath, [script], {
      cwd: root,
      encoding: 'utf8',
    })
    assert.equal(r.status, 0, r.stderr || r.stdout)
    assert.match(r.stdout, /ok/)
  })
})
