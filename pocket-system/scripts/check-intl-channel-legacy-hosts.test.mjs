import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, it } from 'node:test'

const script = join(dirname(fileURLToPath(import.meta.url)), 'check-intl-channel-legacy-hosts.mjs')

describe('check-intl-channel-legacy-hosts', () => {
  it('passes on current intl channel sources', () => {
    const r = spawnSync(process.execPath, [script], {
      encoding: 'utf8',
      env: { ...process.env },
    })
    if (r.status !== 0) {
      assert.fail(r.stderr || r.stdout || `exit ${r.status}`)
    }
    assert.match(r.stdout, /ok/)
  })
})