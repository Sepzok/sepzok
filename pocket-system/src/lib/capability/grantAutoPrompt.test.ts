import { readStudioViewSource } from '../../../scripts/lib/read-studio-source.mjs'
import assert from 'node:assert/strict'
import { describe, it, beforeEach } from 'node:test'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  clearGrantAutoPromptDismissed,
  declaredRequestsForAutoCapabilityGrant,
  noteGrantAutoPromptDismissed,
  resetGrantAutoPromptForTests,
  shouldAutoShowCapabilityGrant,
} from './grantAutoPrompt.ts'

const here = dirname(fileURLToPath(import.meta.url))

describe('grantAutoPrompt', () => {
  beforeEach(() => {
    resetGrantAutoPromptForTests()
  })

  it('hides auto sheet after dismiss until cleared', () => {
    assert.equal(shouldAutoShowCapabilityGrant('app-a'), true)
    noteGrantAutoPromptDismissed('app-a')
    assert.equal(shouldAutoShowCapabilityGrant('app-a'), false)
    assert.equal(shouldAutoShowCapabilityGrant('app-b'), true)
    clearGrantAutoPromptDismissed('app-a')
    assert.equal(shouldAutoShowCapabilityGrant('app-a'), true)
  })

  it('the open sheet lists required rows only; optional rows wait for first use', () => {
    const speech = { connectionId: 'sepzok-speech', capabilities: ['speech_synthesis'] }
    const llm = { connectionId: 'sepzok-llm', capabilities: ['chat_completions'] }
    assert.deepEqual(
      declaredRequestsForAutoCapabilityGrant({
        requestedCapabilities: [llm, { ...speech, optional: true }],
      }),
      [llm],
    )
    assert.deepEqual(
      declaredRequestsForAutoCapabilityGrant({
        requestedCapabilities: [{ ...speech, optional: true }],
      }),
      [],
    )
    assert.deepEqual(declaredRequestsForAutoCapabilityGrant({ requestedCapabilities: null }), [])
  })

  it('Studio and Run auto paths consult the gate; wait opener does not', () => {
    const studio = readStudioViewSource()
    const run = readFileSync(join(here, '../../views/RunView.tsx'), 'utf8')
    const prompt = readFileSync(
      join(here, '../../components/CapabilityGrantPrompt.tsx'),
      'utf8',
    )
    assert.match(studio, /shouldAutoShowCapabilityGrant/)
    assert.match(run, /shouldAutoShowCapabilityGrant/)
    assert.match(studio, /declaredRequestsForAutoCapabilityGrant/)
    assert.match(run, /declaredRequestsForAutoCapabilityGrant/)
    assert.match(prompt, /noteGrantAutoPromptDismissed/)
    assert.match(prompt, /clearGrantAutoPromptDismissed/)
    // waitForAppGrant opener still forces the sheet without the auto gate
    assert.match(studio, /bindGrantWaitOpener\(openGrant\)/)
    const openGrantBlock = studio.slice(
      studio.indexOf('const openGrant'),
      studio.indexOf('bindGrantWaitOpener'),
    )
    assert.doesNotMatch(openGrantBlock, /shouldAutoShowCapabilityGrant/)
  })

  it('auto grant uses declared caps only — cleared declarations stay quiet', () => {
    assert.deepEqual(
      declaredRequestsForAutoCapabilityGrant({ requestedCapabilities: null as never }),
      [],
    )
    assert.deepEqual(
      declaredRequestsForAutoCapabilityGrant({ requestedCapabilities: [] }),
      [],
    )
    assert.deepEqual(
      declaredRequestsForAutoCapabilityGrant({
        requestedCapabilities: [
          {
            connectionId: 'sepzok-speech',
            capabilities: ['speech_synthesis'],
          },
        ],
      }),
      [
        {
          connectionId: 'sepzok-speech',
          capabilities: ['speech_synthesis'],
        },
      ],
    )
  })
})
