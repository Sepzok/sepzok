import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const src = readFileSync(join(here, '../web/components/LinkedHomePanel.tsx'), 'utf8')

test('ownership question opens before the peer probe, so a slow or failed probe cannot gate it', () => {
  const start = src.indexOf('const justPaired = consumeJustPaired()')
  assert.ok(start > 0)
  const block = src.slice(start, start + 1800)
  const confirm = block.indexOf('setMineJoinTarget({')
  const engage = block.indexOf('await engageBoundPeer(justPaired)')
  assert.ok(confirm > 0 && engage > confirm)
})
