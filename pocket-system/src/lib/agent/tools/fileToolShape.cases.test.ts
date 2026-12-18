import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import { inspectWriteFileArgs } from './fileToolShape.ts'

const here = dirname(fileURLToPath(import.meta.url))
const cases = JSON.parse(
  readFileSync(join(here, 'fileToolShape.cases.json'), 'utf8'),
) as Array<{ arguments: string; expectRejectKind: string | null }>

describe('fileToolShape shared cases', () => {
  it('matches the shared JSON fixture used by Kotlin', () => {
    assert.ok(cases.length >= 5)
    for (const row of cases) {
      const shape = inspectWriteFileArgs(JSON.parse(row.arguments))
      assert.equal(shape.rejectKind, row.expectRejectKind, row.arguments)
    }
  })
})
