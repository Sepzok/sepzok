import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  GATEWAY_MAX_EXCLUSIVE_PRIORITY,
  manifestProvidesAllowed,
  parseGatewayContributions,
  parseHostPluginManifest,
} from './hostPluginManifest.ts'
import { HOST_SPACES } from './hostPlugins.ts'

const baseManifest = {
  id: 'demo-extra-search',
  kind: 'web-search',
  layer: 'L1',
  provides: [HOST_SPACES.webSearch],
  requires: [],
  titleKey: 'settings.hostPlugin.webSearch.title',
  summaryKey: 'settings.hostPlugin.webSearch.summary',
  permissions: ['web.search'],
  resolveState: 'resolveWebSearch',
}

describe('hostPluginManifest', () => {
  it('parses valid gateway manifest', () => {
    const manifest = parseHostPluginManifest(baseManifest)
    assert.ok(manifest)
    assert.equal(manifest!.id, 'demo-extra-search')
    assert.equal(manifestProvidesAllowed(manifest!), true)
  })

  it('rejects manifest with provides outside permissions', () => {
    const manifest = parseHostPluginManifest({
      ...baseManifest,
      id: 'bad',
      kind: 'capability',
      provides: [HOST_SPACES.http],
      permissions: ['web.search'],
    })
    assert.equal(manifest, null)
  })

  it('rejects exclusive UI provides even with smuggled permissions key', () => {
    const manifest = parseHostPluginManifest({
      ...baseManifest,
      id: 'bad-ui',
      provides: [HOST_SPACES.uiHome],
      permissions: ['web.search'],
    })
    assert.equal(manifest, null)
    assert.equal(
      parseHostPluginManifest({
        ...baseManifest,
        id: 'bad-skin',
        provides: [HOST_SPACES.uiSkin],
        permissions: ['web.search'],
      }),
      null,
    )
  })

  it('rejects unknown permissions', () => {
    const manifest = parseHostPluginManifest({
      ...baseManifest,
      permissions: ['ui.home'],
    })
    assert.equal(manifest, null)
  })

  it('rejects L2 layer and defaultEnabled true', () => {
    assert.equal(parseHostPluginManifest({ ...baseManifest, layer: 'L2' }), null)
    assert.equal(
      parseHostPluginManifest({
        ...baseManifest,
        hostUserToggle: { defaultEnabled: true },
      }),
      null,
    )
  })

  it('rejects exclusivePriority above gateway cap', () => {
    const manifest = parseHostPluginManifest({
      ...baseManifest,
      exclusivePriority: GATEWAY_MAX_EXCLUSIVE_PRIORITY + 1,
    })
    assert.equal(manifest, null)
  })

  it('rejects invalid requires service id', () => {
    const manifest = parseHostPluginManifest({
      ...baseManifest,
      requires: ['not.a.real.space'],
    })
    assert.equal(manifest, null)
  })

  it('parses contributions only when permission covers anchor', () => {
    const ok = parseGatewayContributions(
      [
        {
          point: 'settings.nav',
          id: 'demo-nav',
          settingsNav: {
            parent: 'gateway',
            targetPage: 'gateway-packages',
            titleKey: 'settings.nav.gatewayPackages',
          },
        },
      ],
      ['settings.nav'],
    )
    assert.ok(ok)
    assert.equal(ok!.length, 1)

    const blocked = parseGatewayContributions(
      [
        {
          point: 'shell.tab',
          id: 'demo-tab',
          shellTab: { type: 'home' },
        },
      ],
      ['settings.nav'],
    )
    assert.equal(blocked, null)
  })

  it('throws when resolveState is missing or unknown', () => {
    assert.throws(
      () => parseHostPluginManifest({ ...baseManifest, resolveState: '' }),
      /gateway manifest resolveState is missing/,
    )
    const { resolveState: _ignored, ...without } = baseManifest
    assert.throws(
      () => parseHostPluginManifest(without),
      /gateway manifest resolveState is missing/,
    )
    assert.throws(
      () => parseHostPluginManifest({ ...baseManifest, resolveState: 'resolveMissing' }),
      /unknown host plugin state resolver: resolveMissing/,
    )
  })

  it('rejects gateway.hostPlugins contribution point', () => {
    const blocked = parseGatewayContributions(
      [{ point: 'gateway.hostPlugins', id: 'x' }],
      ['settings.nav'],
    )
    assert.equal(blocked, null)
  })
})
