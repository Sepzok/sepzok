import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import { isConcurrencySafe } from './toolSchedule.ts'

const here = dirname(fileURLToPath(import.meta.url))
const cases = JSON.parse(
  readFileSync(join(here, 'toolSchedule.cases.json'), 'utf8'),
) as Array<{
  name: string
  arguments?: string
  inFlightPaths?: string[]
  expectSafe: boolean
}>

describe('toolSchedule shared cases', () => {
  it('matches the shared JSON fixture used by Kotlin', () => {
    assert.ok(cases.length >= 8)
    for (const row of cases) {
      const safe = isConcurrencySafe(row.name, row.arguments ?? '{}', {
        inFlightPaths: row.inFlightPaths,
      })
      assert.equal(safe, row.expectSafe, row.name)
    }
  })
})
