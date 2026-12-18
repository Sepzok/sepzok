import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { installChannelSlot } from '../capability/query.ts'
import { PLAYER_BUNDLED_APP_ID } from './ids.ts'
import { LEGACY_GAME_PACKAGE_PREFIX } from './legacyGameKey.ts'
import { isPlayerBuild } from './mode.ts'
import {
  loadPlayerBundledPackage,
  playerBootNavigation,
  resolveInitialPlayerApp,
  resolvePlayerAwareBootNavigation,
} from './boot.ts'
import {
  canPackLightAppApk,
  packLightAppApkBlockedReason,
  shouldOfferPackLightAppApk,
} from './eligibility.ts'

const bundled = JSON.stringify({
  format: 'sepzok-app',
  version: 1,
  exportedAt: '2026-01-01T00:00:00.000Z',
  app: {
    name: '试玩',
    files: { 'index.html': '<html><body>ok</body></html>' },
    entry: 'index.html',
  },
})

describe('player boot', () => {
  it('player SPA does not keep the host swipe pager live', async () => {
    const { readFileSync } = await import('node:fs')
    const { dirname, join } = await import('node:path')
    const { fileURLToPath } = await import('node:url')
    const here = dirname(fileURLToPath(import.meta.url))
    const router = readFileSync(join(here, '../../app/AppRouter.tsx'), 'utf8')
    assert.match(router, /!isPlayerBuild\(\) && isSwipeableHostView\(view\)/)
    assert.match(router, /: playerReady \?\s*\(\s*<HostSwipePage/)
  })

  it('is a player build when player.boot is on', () => {
    installChannelSlot(null)
    assert.equal(isPlayerBuild(), false)
    installChannelSlot({ capabilities: { 'player.boot': 'on' } })
    assert.equal(isPlayerBuild(), true)
    installChannelSlot(null)
  })

  it('boots run + standalone and skips onboarding / invite', () => {
    const nav = playerBootNavigation()
    assert.equal(nav.view, 'run')
    assert.equal(nav.session.presentation, 'standalone')
    assert.equal(nav.session.appId, PLAYER_BUNDLED_APP_ID)
    assert.notEqual(nav.view, 'onboarding')
    assert.notEqual(nav.view, 'invite')
    installChannelSlot(null)
    const skipped = resolvePlayerAwareBootNavigation({} as ImportMetaEnv)
    assert.equal(skipped, null)
    installChannelSlot({ capabilities: { 'player.boot': 'on' } })
    const hit = resolvePlayerAwareBootNavigation({} as ImportMetaEnv)
    assert.equal(hit?.view, 'run')
    installChannelSlot(null)
  })

  it('loads bundled sepzok app as the player app', async () => {
    const fetchImpl = (async () =>
      new Response(bundled, { status: 200 })) as unknown as typeof fetch
    const app = await loadPlayerBundledPackage(fetchImpl)
    assert.equal(app.id, PLAYER_BUNDLED_APP_ID)
    assert.equal(app.name, '试玩')
    assert.equal(app.files['index.html']?.includes('ok'), true)
  })

  it('reads inline boot JSON when present in the document', () => {
    const prev = globalThis.document
    const el = {
      textContent: bundled,
    }
    globalThis.document = {
      getElementById: (id: string) =>
        id === 'pocket-player-inline' ? el : null,
    } as Document
    try {
      installChannelSlot({ capabilities: { 'player.boot': 'on' } })
      const app = resolveInitialPlayerApp({} as ImportMetaEnv)
      assert.equal(app?.id, PLAYER_BUNDLED_APP_ID)
      assert.equal(app?.name, '试玩')
    } finally {
      installChannelSlot(null)
      globalThis.document = prev
    }
  })
})

describe('pack eligibility', () => {
  it('rejects home, play, and empty apps', () => {
    assert.equal(
      packLightAppApkBlockedReason({
        role: 'home',
        files: { 'index.html': 'x' },
      }),
      'home',
    )
    assert.equal(
      packLightAppApkBlockedReason({
        role: 'app',
        packageKey: `${LEGACY_GAME_PACKAGE_PREFIX}demo`,
        files: { 'index.html': 'x' },
      }),
      'play',
    )
    assert.equal(
      packLightAppApkBlockedReason({
        role: 'app',
        packageKey: 'sepzok-draw.doc:demo',
        files: { 'draw.p2d.json': '{}' },
      }),
      'draw',
    )
    assert.equal(
      packLightAppApkBlockedReason({
        role: 'app',
        packageKey: 'sepzok.voxel.world:demo:abc',
        files: { 'world.pvox': 'e30=' },
      }),
      'voxel',
    )
    assert.equal(
      packLightAppApkBlockedReason({ role: 'app', files: {} }),
      'empty',
    )
    assert.equal(
      canPackLightAppApk({
        role: 'app',
        files: { 'index.html': 'x' },
      }),
      true,
    )
    installChannelSlot({ capabilities: { 'player.boot': 'on' } })
    assert.equal(
      shouldOfferPackLightAppApk(
        { role: 'app', files: { 'index.html': 'x' } },
        {} as ImportMetaEnv,
      ),
      false,
    )
    installChannelSlot(null)
    assert.equal(
      shouldOfferPackLightAppApk(
        { role: 'app', files: { 'index.html': 'x' } },
        {} as ImportMetaEnv,
      ),
      true,
    )
    assert.equal(
      shouldOfferPackLightAppApk({ role: 'app', files: {} }, {} as ImportMetaEnv),
      true,
    )
  })
})
