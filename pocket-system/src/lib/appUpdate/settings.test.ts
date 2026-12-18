import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { afterEach, beforeEach, describe, it } from 'node:test'
import { installChannelSlot } from '../capability/query.ts'
import {
  loadAppUpdateManifestUrl,
  seedAppUpdateManifestUrlOnce,
  shouldRewriteRetiredOfficialAppUpdateUrl,
} from './settings.ts'

const HOST = 'packs.example'
const LEGACY = 'old.example'
const BRAND = 'brand.example'
const WWW = 'www.brand.example'
const TIP_CHANNEL = 'tip-channel'
const OLD_A = 'old-a'
const OLD_B = 'old-b'
const OLD_C = 'old-c'
const STAGE_CHANNEL = 'stage-prefix'
const TIP = `https://${HOST}/${TIP_CHANNEL}/latest.json`
const RETIRED_A = `https://${HOST}/${OLD_A}/latest.json`
const RETIRED_B = `https://${HOST}/${OLD_B}/latest.json`
const RETIRED_C = `https://${HOST}/${OLD_C}/latest.json`
const LEGACY_TIP = `https://${LEGACY}/${TIP_CHANNEL}/latest.json`
const STAGE = `https://${HOST}/${STAGE_CHANNEL}/latest.json`
const CUSTOM = 'https://updates.example.com/my-app/latest.json'
const MIRROR_TIP = `https://${BRAND}/${TIP_CHANNEL}/latest.json`
const WWW_MIRROR_TIP = `https://${WWW}/${TIP_CHANNEL}/latest.json`
const WWW_RETIRED = `https://${WWW}/${OLD_A}/latest.json`

const store = new Map<string, string>()

function installLocalStorage() {
  store.clear()
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
      setItem: (k: string, v: string) => {
        store.set(k, String(v))
      },
      removeItem: (k: string) => {
        store.delete(k)
      },
    },
  })
}

beforeEach(() => {
  installChannelSlot({
    config: {
      updateChannel: TIP_CHANNEL,
      retiredUpdateChannels: [OLD_A, OLD_B, OLD_C, STAGE_CHANNEL],
      previewUpdatePrefix: STAGE_CHANNEL,
      legacyUpdateHost: LEGACY,
      updateHosts: [HOST, LEGACY, BRAND, WWW],
    },
  })
})

afterEach(() => {
  store.clear()
  installChannelSlot(null)
})

describe('shouldRewriteRetiredOfficialAppUpdateUrl', () => {
  it('rewrites retired official channels to tip default', () => {
    assert.equal(shouldRewriteRetiredOfficialAppUpdateUrl(RETIRED_A, TIP), true)
    assert.equal(shouldRewriteRetiredOfficialAppUpdateUrl(RETIRED_B, TIP), true)
    assert.equal(shouldRewriteRetiredOfficialAppUpdateUrl(RETIRED_C, TIP), true)
  })

  it('rewrites tip channel on shut-down legacy host', () => {
    assert.equal(shouldRewriteRetiredOfficialAppUpdateUrl(LEGACY_TIP, TIP), true)
  })

  it('keeps tip channel on live official or brand mirror', () => {
    assert.equal(shouldRewriteRetiredOfficialAppUpdateUrl(TIP, TIP), false)
    assert.equal(shouldRewriteRetiredOfficialAppUpdateUrl(MIRROR_TIP, TIP), false)
    assert.equal(shouldRewriteRetiredOfficialAppUpdateUrl(WWW_MIRROR_TIP, TIP), false)
    assert.equal(shouldRewriteRetiredOfficialAppUpdateUrl(WWW_RETIRED, TIP), true)
  })

  it('does not embed an update URL', () => {
    const src = readFileSync(new URL('./settings.ts', import.meta.url), 'utf8')
    assert.equal(src.includes('https://'), false)
  })

  it('keeps custom hosts', () => {
    assert.equal(shouldRewriteRetiredOfficialAppUpdateUrl(CUSTOM, TIP), false)
  })

  it('moves a preview package off any other official channel onto its stage channel', () => {
    assert.equal(shouldRewriteRetiredOfficialAppUpdateUrl(TIP, STAGE), true)
    assert.equal(shouldRewriteRetiredOfficialAppUpdateUrl(RETIRED_C, STAGE), true)
    assert.equal(shouldRewriteRetiredOfficialAppUpdateUrl(STAGE, STAGE), false)
    assert.equal(shouldRewriteRetiredOfficialAppUpdateUrl(CUSTOM, STAGE), false)
  })

  it('never moves a formal package onto the preview channel', () => {
    assert.equal(shouldRewriteRetiredOfficialAppUpdateUrl(STAGE, TIP), true)
    assert.equal(shouldRewriteRetiredOfficialAppUpdateUrl(TIP, TIP), false)
  })

  it('does not rewrite when default is empty', () => {
    assert.equal(shouldRewriteRetiredOfficialAppUpdateUrl(RETIRED_A, ''), false)
  })
})

describe('seedAppUpdateManifestUrlOnce', () => {
  it('rewrites a stuck retired channel to the baked tip URL', () => {
    installLocalStorage()
    store.set('sepzok.appUpdate.manifestUrl', RETIRED_A)
    store.set('sepzok.appUpdate.manifestUrlSeeded', '1')
    const out = seedAppUpdateManifestUrlOnce(TIP, false)
    assert.equal(out, TIP)
    assert.equal(loadAppUpdateManifestUrl(), TIP)
  })

  it('official channel, developer mode off: foreign host is reset to default', () => {
    installLocalStorage()
    store.set('sepzok.appUpdate.manifestUrl', CUSTOM)
    store.set('sepzok.appUpdate.manifestUrlSeeded', '1')
    const out = seedAppUpdateManifestUrlOnce(TIP, false)
    assert.equal(out, TIP)
    assert.equal(loadAppUpdateManifestUrl(), TIP)
  })

  it('official channel, developer mode on: custom source is kept', () => {
    installLocalStorage()
    store.set('sepzok.appUpdate.manifestUrl', CUSTOM)
    store.set('sepzok.appUpdate.manifestUrlSeeded', '1')
    const out = seedAppUpdateManifestUrlOnce(TIP, true)
    assert.equal(out, CUSTOM)
    assert.equal(loadAppUpdateManifestUrl(), CUSTOM)
  })

  it('official channel, developer mode off: official mirror host is kept', () => {
    installLocalStorage()
    store.set('sepzok.appUpdate.manifestUrl', MIRROR_TIP)
    store.set('sepzok.appUpdate.manifestUrlSeeded', '1')
    const out = seedAppUpdateManifestUrlOnce(TIP, false)
    assert.equal(out, MIRROR_TIP)
    assert.equal(loadAppUpdateManifestUrl(), MIRROR_TIP)
  })

  it('self-hosted channel without official hosts keeps the user source', () => {
    installChannelSlot({
      config: {
        updateChannel: TIP_CHANNEL,
        retiredUpdateChannels: [],
        previewUpdatePrefix: '',
        legacyUpdateHost: '',
        updateHosts: [],
      },
    })
    installLocalStorage()
    store.set('sepzok.appUpdate.manifestUrl', CUSTOM)
    store.set('sepzok.appUpdate.manifestUrlSeeded', '1')
    const out = seedAppUpdateManifestUrlOnce(TIP, false)
    assert.equal(out, CUSTOM)
    assert.equal(loadAppUpdateManifestUrl(), CUSTOM)
  })

  it('seeds once when empty', () => {
    installLocalStorage()
    const out = seedAppUpdateManifestUrlOnce(TIP, false)
    assert.equal(out, TIP)
    assert.equal(loadAppUpdateManifestUrl(), TIP)
    assert.equal(store.get('sepzok.appUpdate.manifestUrlSeeded'), '1')
  })
})
