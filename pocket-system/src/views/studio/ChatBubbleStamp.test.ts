import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))

describe('studio ChatBubbleStamp re-export', () => {
  it('re-exports the shared stamp module', () => {
    const src = readFileSync(join(here, './ChatBubbleStamp.tsx'), 'utf8')
    assert.match(src, /components\/chat\/ChatBubbleStamp/)
    assert.match(src, /export \{/)
  })
})
