import { writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  buildCreateReplayLoopDocument,
  loadCreateReplayFixture,
} from '../src/lib/studio/createReplay.ts'

const here = dirname(fileURLToPath(import.meta.url))
const fixture = loadCreateReplayFixture('expense-v1')
const doc = buildCreateReplayLoopDocument(fixture, 'expense-v1-loop-fixture')
const json = `${JSON.stringify(doc, null, 2)}\n`
const web = join(here, '../src/lib/studio/fixtures/create-expense-loop.json')
const android = join(
  here,
  '../apps/mobile-shell/android/app/src/test/resources/studio/create-expense-loop.json',
)
writeFileSync(web, json)
writeFileSync(android, json)
console.log(`wrote ${web}\nwrote ${android}`)
