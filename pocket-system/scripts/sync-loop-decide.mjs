import { copyFileSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const pairs = [
  [
    join(here, '../src/lib/agent/kernel/loopDecide.cases.json'),
    join(
      here,
      '../apps/mobile-shell/android/app/src/test/resources/studio/loopDecide.cases.json',
    ),
  ],
  [
    join(here, '../src/lib/agent/kernel/loopFixture.json'),
    join(
      here,
      '../apps/mobile-shell/android/app/src/test/resources/studio/loopFixture.json',
    ),
  ],
  [
    join(here, '../src/lib/agent/tools/askUserCopy.cases.json'),
    join(
      here,
      '../apps/mobile-shell/android/app/src/test/resources/studio/askUserCopy.cases.json',
    ),
  ],
  [
    join(here, '../src/lib/agent/kernel/toolSchedule.cases.json'),
    join(
      here,
      '../apps/mobile-shell/android/app/src/test/resources/studio/toolSchedule.cases.json',
    ),
  ],
  [
    join(here, '../src/lib/agent/tools/fileToolShape.cases.json'),
    join(
      here,
      '../apps/mobile-shell/android/app/src/test/resources/studio/fileToolShape.cases.json',
    ),
  ],
]
for (const [web, android] of pairs) {
  copyFileSync(web, android)
  console.log(`copied ${web} (${readFileSync(web).length} bytes)\n${android}`)
}
