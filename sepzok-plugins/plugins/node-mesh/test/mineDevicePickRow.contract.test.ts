import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'

describe('mine device pick row', () => {
  it('uses the shared device row', () => {
    const src = readFileSync(
      join(
        dirname(fileURLToPath(import.meta.url)),
        '../web/components/MineDevicePickModal.tsx',
      ),
      'utf8',
    )
    assert.match(src, /DeviceRosterRow/)
  })
})
