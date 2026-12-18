import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { listOfficialTemplatesForChannel } from './channelTemplates.ts'
import { listBuiltinOfficialTemplates } from './resolve.ts'
import {
  groupByShelfGroup,
  platformDemoGroup,
  shelfGroupOf,
  shelfGroupsPresent,
  shelfRowDomainOf,
} from './shelfGroup.ts'

describe('shelfGroup', () => {
  it('splits platform demos by capability', () => {
    assert.equal(platformDemoGroup('demo-ai-chat'), 'ai')
    assert.equal(platformDemoGroup('demo-ai-chat-vision'), 'ai')
    assert.equal(platformDemoGroup('demo-reply-chat'), 'slm')
    assert.equal(platformDemoGroup('demo-reply-chat-stream'), 'slm')
    assert.equal(platformDemoGroup('demo-speech-asr'), 'speech')
    assert.equal(platformDemoGroup('demo-remind'), 'notify')
    assert.equal(platformDemoGroup('demo-share-send'), 'share')
    assert.equal(platformDemoGroup('demo-clipboard'), 'share')
    assert.equal(platformDemoGroup('demo-translate'), 'ai')
    assert.equal(platformDemoGroup('demo-decision'), 'slm')
    assert.equal(platformDemoGroup('demo-overlay-modal'), 'device')
    assert.equal(platformDemoGroup('demo-app-theme'), 'device')
    assert.equal(platformDemoGroup('demo-canvas-2d'), 'host')
    assert.equal(platformDemoGroup('demo-quick-actions'), 'host')
    assert.equal(platformDemoGroup('demo-action-provide'), 'host')
    assert.equal(platformDemoGroup('demo-action-invoke'), 'host')
    assert.equal(platformDemoGroup('demo-scan-dispatch'), 'host')
    assert.equal(platformDemoGroup('demo-orientation'), 'device')
    assert.equal(platformDemoGroup('demo-media-pick'), 'device')
    assert.equal(platformDemoGroup('demo-camera-preview'), 'device')
    assert.equal(platformDemoGroup('demo-activity-steps'), 'device')
    assert.equal(platformDemoGroup('demo-lan-room'), 'network')
    assert.equal(platformDemoGroup('demo-capability'), 'host')
    assert.equal(platformDemoGroup('demo-session-data'), 'host')
    assert.equal(platformDemoGroup('demo-home-info'), 'notify')
    assert.equal(platformDemoGroup('demo-device-wake'), 'device')
    assert.equal(platformDemoGroup('demo-list-preview'), 'host')
    assert.equal(platformDemoGroup('demo-home-widget'), 'host')
    assert.equal(platformDemoGroup('demo-web-search'), 'host')
    assert.equal(platformDemoGroup('demo-connections'), 'host')
  })

  it('keeps consumer domains on the catalog field', () => {
    assert.equal(
      shelfGroupOf({ id: 'pocket-ledger', domain: 'productivity', source: 'cloud' }),
      'tools',
    )
    assert.equal(
      shelfGroupOf({ id: 'demo-ai-chat', domain: 'platform', source: 'builtin' }),
      'ai',
    )
  })

  it('groups cloud examples under example, not domain', () => {
    assert.equal(
      shelfGroupOf({
        id: 'hello-official',
        domain: 'platform',
        source: 'cloud',
        kind: 'app',
        shelfRole: 'example',
      }),
      'example',
    )
    assert.equal(
      shelfGroupOf({
        id: 'webgl-lite',
        domain: 'heavy3d',
        source: 'cloud',
        kind: 'app',
        shelfRole: 'example',
      }),
      'example',
    )
    assert.equal(
      shelfGroupOf({
        id: 'speech-ime',
        domain: 'platform',
        source: 'cloud',
        kind: 'app',
        shelfRole: 'app',
      }),
      'platform',
    )
    const groups = shelfGroupsPresent([
      {
        id: 'hello-official',
        domain: 'platform',
        source: 'cloud',
        kind: 'app',
        shelfRole: 'example',
      },
      {
        id: 'webgl-lite',
        domain: 'heavy3d',
        source: 'cloud',
        kind: 'app',
        shelfRole: 'example',
      },
      {
        id: 'webgl-asset-showcase',
        domain: 'heavy3d',
        source: 'cloud',
        kind: 'app',
        shelfRole: 'example',
      },
      {
        id: 'pocket-ledger',
        domain: 'productivity',
        source: 'cloud',
        kind: 'app',
        shelfRole: 'app',
      },
    ])
    assert.deepEqual(groups[0], 'example')
    assert.ok(groups.includes('tools'))
    assert.equal(
      shelfRowDomainOf({
        id: 'hello-official',
        domain: 'platform',
        source: 'cloud',
        kind: 'app',
        shelfRole: 'example',
      }),
      'platform',
    )
    assert.equal(
      shelfRowDomainOf({
        id: 'webgl-lite',
        domain: 'heavy3d',
        source: 'cloud',
        kind: 'app',
        shelfRole: 'example',
      }),
      'creative',
    )
    assert.equal(
      shelfRowDomainOf({
        id: 'demo-ai-chat',
        domain: 'platform',
        source: 'builtin',
      }),
      'ai',
    )
  })

  it('builtin shelf exposes several usable groups', () => {
    const list = listBuiltinOfficialTemplates({ includeHeavy: true, kind: ['app', 'domain'] })
    const groups = shelfGroupsPresent(list)
    assert.ok(groups.includes('ai'))
    assert.ok(groups.includes('slm'))
    assert.ok(groups.includes('speech'))
    assert.ok(groups.includes('notify'))
    assert.ok(groups.includes('share'))
    assert.ok(groups.includes('device'))
    assert.ok(groups.includes('host'))
    assert.ok(groups.includes('network'))
    assert.ok(!groups.includes('platform'))
    assert.ok(groups.length >= 5)
    const sections = groupByShelfGroup(list)
    assert.equal(sections.length, groups.length)
    assert.ok(sections.every((s) => s.items.length > 0))
  })

  it('official cloud channel is empty (samples are not a shelf)', () => {
    const list = listOfficialTemplatesForChannel({
      sourceFilter: 'cloud',
      category: 'apps',
      allowHeavy: true,
      cloudOn: true,
      cloudApps: [
        {
          id: 'pocket-ledger',
          name: '记账',
          description: '',
          version: '1.0.0',
          sha256: '0',
          kind: 'app',
        },
      ],
    })
    assert.deepEqual(list, [])
  })

  it('keeps curated order for consumer domains on the online shelf', () => {
    const groups = shelfGroupsPresent([
      { id: 'habit-dots', domain: 'healthNews', source: 'cloud' },
      { id: 'pocket-ledger', domain: 'productivity', source: 'cloud' },
      { id: 'xiangqi-drill', domain: 'boardGames', source: 'cloud' },
    ])
    assert.deepEqual(groups, [
      'tools',
      'health',
      'games',
    ])
  })
})
