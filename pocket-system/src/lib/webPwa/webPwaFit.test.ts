import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import type { PocketApp } from '../../types.ts'
import {
  classifyWebPwaCapabilities,
  classifyWebPwaCapabilityRequest,
  isWebPwaOk,
} from './webPwaFit.ts'
import { exportStaticPwaBlockedReason } from './eligibility.ts'

function app(
  partial: Partial<PocketApp> & Pick<PocketApp, 'id' | 'name'>,
): PocketApp {
  return {
    description: '',
    files: { 'index.html': '<!doctype html><html><body></body></html>' },
    entry: 'index.html',
    messages: [],
    createdAt: 1,
    updatedAt: 1,
    ...partial,
  }
}

describe('webPwaFit', () => {
  it('allows a pure web app with no host capabilities', () => {
    const a = app({ id: 'notes', name: '笔记' })
    assert.equal(isWebPwaOk(a), true)
    assert.equal(classifyWebPwaCapabilities(a).unavailable.length, 0)
    assert.equal(exportStaticPwaBlockedReason(a), null)
  })

  it('rejects speech host capability', () => {
    assert.equal(
      classifyWebPwaCapabilityRequest({
        connectionId: 'sepzok-speech',
        capabilities: ['speech_recognize'],
      }),
      'unavailable',
    )
    const a = app({
      id: 'voice',
      name: '听写',
      requestedCapabilities: [
        { connectionId: 'sepzok-speech', capabilities: ['speech_recognize'] },
      ],
    })
    assert.equal(isWebPwaOk(a), false)
    assert.equal(exportStaticPwaBlockedReason(a), 'web_tier')
  })

  it('rejects LAN host capability', () => {
    assert.equal(
      classifyWebPwaCapabilityRequest({
        connectionId: 'sepzap-lan',
        capabilities: ['lan_send'],
      }),
      'unavailable',
    )
    const a = app({
      id: 'lan',
      name: '互传',
      requestedCapabilities: [
        { connectionId: 'sepzap-lan', capabilities: ['lan_send'] },
      ],
    })
    assert.equal(isWebPwaOk(a), false)
  })

  it('rejects MCP', () => {
    assert.equal(
      classifyWebPwaCapabilityRequest({
        provider: 'mcp',
        connectionId: 'mcp:demo',
        capabilities: ['tools'],
      }),
      'unavailable',
    )
    const a = app({
      id: 'mcp',
      name: 'MCP',
      requestedCapabilities: [
        {
          provider: 'mcp',
          connectionId: 'mcp:demo',
          capabilities: ['tools'],
        },
      ],
    })
    assert.equal(isWebPwaOk(a), false)
  })

  it('judges speech by its declaration, never by source', () => {
    const files = {
      'index.html': '<!doctype html><html><body><script src="main.js"></script></body></html>',
      'main.js': 'sepzok.speech.recognize().then(function (t) { show(t) })',
    }
    const undeclared = app({ id: 'infer', name: '推断', files })
    assert.equal(
      classifyWebPwaCapabilities(undeclared).unavailable.some(
        (r) => r.connectionId === 'sepzok-speech',
      ),
      false,
    )
    const declared = app({
      id: 'declared',
      name: '声明',
      files,
      requestedCapabilities: [
        { connectionId: 'sepzok-speech', capabilities: ['speech_recognize'] },
      ],
    })
    assert.equal(isWebPwaOk(declared), false)
    assert.ok(
      classifyWebPwaCapabilities(declared).unavailable.some(
        (r) => r.connectionId === 'sepzok-speech',
      ),
    )
  })
})
