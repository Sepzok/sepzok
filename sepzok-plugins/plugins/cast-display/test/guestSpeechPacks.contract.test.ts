import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'

describe('display guest speech packs', () => {
  it('follows the official-network build flag', () => {
    const guest = readFileSync(
      join(
        dirname(fileURLToPath(import.meta.url)),
        '../web/displayCast/guestSpeechPacks.mjs',
      ),
      'utf8',
    )
    assert.match(guest, /__POCKET_CLOUD_BUILD__/)
  })
})
