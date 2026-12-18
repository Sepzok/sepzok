import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, describe, it } from 'node:test'
import { installChannelSlot } from '../../../src/lib/capability/query.ts'
import { DISPLAY_FAVICON_SVG, displayFaviconLink } from '../web/displayCast/displayFavicon.mjs'
import { DISPLAY_LAN_PORT, decodeDisplayLanCode } from '../web/displayCast/lanCode.ts'
import { renderDisplayDiscoverHtml } from '../web/displayCast/discoverHtml.ts'

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '../../..')

afterEach(() => {
  installChannelSlot(null)
  delete (globalThis as { __POCKET_CLOUD_BUILD__?: boolean }).__POCKET_CLOUD_BUILD__
})

describe('display discover html', () => {
  it('is a self-contained page that does not call pocket-api', () => {
    ;(globalThis as { __POCKET_CLOUD_BUILD__?: boolean }).__POCKET_CLOUD_BUILD__ = true
    const html = renderDisplayDiscoverHtml({
      onlineUrl: 'https://example.test/v1/display/online',
    })
    assert.match(html, /输入手机上的数字/)
    assert.doesNotMatch(html, /这场|本场/)
    assert.match(html, /改用远程投屏/)
    assert.doesNotMatch(html, /href="https:\/\/[^"]+\/"/)
    const hosts = [...html.matchAll(/https:\/\/([^/"']+)/g)].map((match) => match[1])
    assert.deepEqual([...new Set(hosts)].sort(), ['example.test'])
    assert.doesNotMatch(html, /href="\/"/)
    assert.doesNotMatch(html, /线上整场/)
    assert.match(html, new RegExp(String(DISPLAY_LAN_PORT)))
    assert.match(html, /https:\/\/example\.test\/v1\/display\/online/)
    assert.doesNotMatch(html, /\/v1\/display\/rooms/)
    assert.doesNotMatch(html, /lan-ready/)
    assert.match(html, /\/ready/)
    assert.match(html, /fetch\(readyHref/)
    assert.match(html, /手机还没准备好/)
    assert.match(html, /location\.protocol !== 'https:'/)
    assert.match(html, /f >= '0' && f <= '7'/)
    assert.match(html, /f === '8' \|\| f === '9'/)
    assert.match(html, /rel="icon"/)
    assert.match(html, /data:image\/svg\+xml,/)
    assert.doesNotMatch(html, /\/v1\/display\/favicon/)
    assert.doesNotMatch(html, /speech-packs/)
    assert.doesNotMatch(html, /speech-engine-ondevice-wasm/)
  })

  it('omits official links when the compile flag is missing', () => {
    delete (globalThis as { __POCKET_CLOUD_BUILD__?: boolean }).__POCKET_CLOUD_BUILD__
    const html = renderDisplayDiscoverHtml({
      onlineUrl: 'https://example.test/v1/display/online',
    })
    assert.doesNotMatch(html, /改用远程投屏/)
    assert.doesNotMatch(html, /example\.test/)
  })

  it('adds the channel site link when that origin is set', () => {
    ;(globalThis as { __POCKET_CLOUD_BUILD__?: boolean }).__POCKET_CLOUD_BUILD__ = true
    installChannelSlot({ config: { publicSiteOrigin: 'https://brand.example' } })
    const html = renderDisplayDiscoverHtml({
      onlineUrl: 'https://example.test/v1/display/online',
    })
    assert.match(html, /href="https:\/\/brand\.example\/"/)
    const hosts = [...html.matchAll(/https:\/\/([^/"']+)/g)].map((match) => match[1])
    assert.deepEqual([...new Set(hosts)].sort(), ['brand.example', 'example.test'])
  })

  it('inlines the host website favicon', () => {
    const publicSvg = readFileSync(join(repoRoot, 'public/favicon.svg'), 'utf8')
    assert.equal(DISPLAY_FAVICON_SVG, publicSvg)
    assert.match(displayFaviconLink(), /rel="icon"/)
    assert.equal(renderDisplayDiscoverHtml().includes(displayFaviconLink()), true)
  })

  it('keeps the same jump host as the TypeScript decoder', () => {
    const html = renderDisplayDiscoverHtml()
    assert.ok(decodeDisplayLanCode('000264'))
    assert.match(html, /192\.168/)
    assert.match(html, /location\.replace\(href\)/)
    assert.match(html, /pocket-display-last/)
    assert.match(html, /复制地址/)
  })

  it('matches the saved public file', () => {
    const html = renderDisplayDiscoverHtml()
    const saved = readFileSync(join(repoRoot, 'public/display-discover.html'), 'utf8')
    assert.equal(saved, html)
  })
})
