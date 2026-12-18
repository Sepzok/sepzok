import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import { installChannelSlot } from '../capability/query.ts'
import { homeDockVoiceInputOn } from './homeDockVoice.ts'

const here = dirname(fileURLToPath(import.meta.url))

describe('home dock voice capability', () => {
  it('follows the home dock voice capability', () => {
    installChannelSlot({ capabilities: { 'home.dockVoice': 'off' } })
    assert.equal(homeDockVoiceInputOn(), false)
    installChannelSlot({ capabilities: { 'home.dockVoice': 'on' } })
    assert.equal(homeDockVoiceInputOn(), true)
    installChannelSlot(null)
    const src = readFileSync(join(here, 'homeDockVoice.ts'), 'utf8')
    assert.match(src, /capabilityOn\('home\.dockVoice'\)/)
    assert.doesNotMatch(src, /sepzok\.home\.chatInputMode/)
  })
})