import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import { askUserCopyNeedsRewrite } from './execute/gateTools.ts'

const here = dirname(fileURLToPath(import.meta.url))
const cases = JSON.parse(
  readFileSync(join(here, 'askUserCopy.cases.json'), 'utf8'),
) as Array<{ question: string; options?: string[]; expectRewrite: boolean }>

describe('askUserCopy shared cases', () => {
  it('matches the shared JSON fixture used by Kotlin', () => {
    assert.ok(cases.length >= 5)
    for (const row of cases) {
      const rewrite = askUserCopyNeedsRewrite(row.question, row.options)
      if (row.expectRewrite) assert.ok(rewrite, row.question)
      else assert.equal(rewrite, null, row.question)
    }
  })
})
