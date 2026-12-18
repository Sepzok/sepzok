import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))

describe('OnlineConnectionPage mine scan chrome', () => {
  it('does not open 我的服务 from the online connection page', () => {
    const page = readFileSync(join(here, 'OnlineConnectionPage.tsx'), 'utf8')
    assert.doesNotMatch(page, /MineConnectScanCard/)
    assert.doesNotMatch(page, /MineConnectOnSpotModal/)
    assert.doesNotMatch(page, /scanMineConnectDraft/)
    assert.doesNotMatch(page, /sepzok-mine:v1/)
  })

  it('gates Offline profile behind BYOK shipping', () => {
    const page = readFileSync(join(here, 'OnlineConnectionPage.tsx'), 'utf8')
    assert.match(page, /isByokShippingAllowed/)
    assert.match(page, /allowOffline/)
    assert.match(page, /if \(allowOffline\)/)
  })

  it('does not offer a selfhost profile on the connection page', () => {
    const page = readFileSync(join(here, 'OnlineConnectionPage.tsx'), 'utf8')
    assert.doesNotMatch(page, /selfhostServiceUiAllowed/)
    assert.doesNotMatch(page, /allowSelfhost/)
    assert.match(page, /next === 'selfhost'/)
  })
})
