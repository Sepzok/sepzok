import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import { resolveVoiceChatRoute } from './routeMatrix.ts'

const here = dirname(fileURLToPath(import.meta.url))

describe('voiceChat route points gate', () => {
  it('treats exhausted quota as official-unavailable in default deps wiring', () => {
    const src = readFileSync(join(here, 'route.ts'), 'utf8')
    assert.match(src, /readPointsGate\('chat'\)/)
    assert.match(src, /state !== 'exhausted'/)
  })

  it('exhausted without local model resolves to none via route matrix', () => {
    assert.equal(
      resolveVoiceChatRoute({
        officialReady: false,
        ondeviceReady: false,
        pinLocal: false,
      }),
      'none',
    )
  })
})