import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { CapabilityServiceGroup } from './CapabilityServiceGroup'
import type { CapabilityModule, CapabilityModuleSlot } from '../lib/capability/modules/index.ts'

function module(id: string, slot: CapabilityModuleSlot, titleKey: string): CapabilityModule {
  return { id, slot, titleKey, source: 'runtime', install: 'none' }
}

describe('CapabilityServiceGroup', () => {
  const callbacks = { onOpen: () => {}, onEnable: () => true }

  it('renders one current row per available slot with active service name and progress', () => {
    const llm = module('model-a', 'llm', 'Model A')
    const asr = module('speech-a', 'asr', 'Speech A')
    const html = renderToStaticMarkup(createElement(CapabilityServiceGroup, {
      slots: ['llm', 'asr'], error: '', confirming: false, ...callbacks,
      options: [
        { mod: llm, selectable: true, enabled: true, status: 'Downloading 40%' },
        { mod: asr, selectable: true, enabled: true, status: 'Ready' },
      ],
    }))
    assert.equal((html.match(/data-testid="service-/g) ?? []).length, 2)
    assert.match(html, /Model A/)
    assert.match(html, /Downloading 40%/)
    assert.match(html, /Speech A/)
  })

  it('does not make a nonselectable, disabled pack the current service', () => {
    const pack = { ...module('speech-pack', 'asr', 'Speech Pack'), install: 'pack' as const, packId: 'speech' }
    const cloud = module('speech-cloud', 'asr', 'Speech Cloud')
    const html = renderToStaticMarkup(createElement(CapabilityServiceGroup, {
      slots: ['asr'], error: '', confirming: false, ...callbacks,
      options: [
        { mod: pack, selectable: false, enabled: false, status: 'Downloading 47%' },
        { mod: cloud, selectable: true, enabled: true, status: 'Connected' },
      ],
    }))
    assert.match(html, /Speech Cloud/)
    assert.match(html, /Connected/)
    assert.doesNotMatch(html, /Speech Pack|47%/)
    assert.doesNotMatch(html, /Inactive/)
  })

  it('renders nothing when there are no available options', () => {
    const html = renderToStaticMarkup(createElement(CapabilityServiceGroup, {
      slots: ['llm'], options: [], error: '', confirming: false, ...callbacks,
    }))
    assert.equal(html, '')
  })
})
