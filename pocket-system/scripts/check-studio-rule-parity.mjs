#!/usr/bin/env node
/** Shared Studio rule fixtures must match on web and Android test resources. */
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const pairs = [
  [
    'src/lib/agent/kernel/loopDecide.cases.json',
    'apps/mobile-shell/android/app/src/test/resources/studio/loopDecide.cases.json',
  ],
  [
    'src/lib/agent/kernel/loopFixture.json',
    'apps/mobile-shell/android/app/src/test/resources/studio/loopFixture.json',
  ],
  [
    'src/lib/agent/tools/askUserCopy.cases.json',
    'apps/mobile-shell/android/app/src/test/resources/studio/askUserCopy.cases.json',
  ],
  [
    'src/lib/agent/kernel/toolSchedule.cases.json',
    'apps/mobile-shell/android/app/src/test/resources/studio/toolSchedule.cases.json',
  ],
  [
    'src/lib/agent/tools/fileToolShape.cases.json',
    'apps/mobile-shell/android/app/src/test/resources/studio/fileToolShape.cases.json',
  ],
]
let failed = false
for (const [web, android] of pairs) {
  const a = createHash('sha256').update(readFileSync(join(here, '..', web))).digest('hex')
  const b = createHash('sha256').update(readFileSync(join(here, '..', android))).digest('hex')
  if (a !== b) {
    console.error(`check-studio-rule-parity: mismatch\n  ${web}\n  ${android}`)
    failed = true
  } else {
    console.log(`ok\t${web}`)
  }
}
process.exit(failed ? 1 : 0)
