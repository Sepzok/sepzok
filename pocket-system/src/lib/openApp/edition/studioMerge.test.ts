import { readStudioViewSource } from '../../../../scripts/lib/read-studio-source.mjs'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, it } from 'node:test'

const here = dirname(fileURLToPath(import.meta.url))
const root = join(here, '../../../..')

describe('linked merge studio wiring', () => {
  it('StudioView mounts StudioLinkedMergePanel', () => {
    const src = readStudioViewSource()
    assert.match(src, /StudioLinkedMergePanel/)
    assert.match(src, /studio-linked-merge|StudioLinkedMergePanel/)
  })

  it('docs state dual-author merge contract', () => {
    const doc = readFileSync(
      join(root, 'docs/REPLICA_ARCHITECTURE.md'),
      'utf8',
    )
    assert.match(doc, /双作者/)
    assert.match(doc, /edition/)
    assert.match(doc, /创作台/)
    assert.match(doc, /禁止静默整包盖/)
  })
})
