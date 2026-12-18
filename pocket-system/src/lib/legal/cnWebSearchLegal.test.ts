import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { readFileSync, readdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const channelsCn = join(
  dirname(fileURLToPath(import.meta.url)),
  '../../../../regional-channel-fixture/channels',
)
const legalZh = join(
  dirname(fileURLToPath(import.meta.url)),
  '../../../public/legal/zh-CN',
)

const WEB_SEARCH_LEGAL = /联网搜索|联网检索|腾讯云联网搜索/

describe('cn channels vs zh-CN legal web search', () => {
  it('official cn channels without web-search plugin keep web.search off', () => {
    for (const name of readdirSync(channelsCn)) {
      if (!name.endsWith('.json')) continue
      const doc = JSON.parse(readFileSync(join(channelsCn, name), 'utf8'))
      if (doc.region !== 'cn' || doc.tier === 'player') continue
      const hasPlugin = (doc.plugins ?? []).includes('web-search')
      const cap = doc.capabilities?.['web.search']
      assert.equal(
        hasPlugin,
        false,
        `${name} must not list web-search in plugins`,
      )
      if (doc.capabilities != null) {
        assert.equal(
          doc.capabilities['web.search'],
          'off',
          `${name} must set web.search off`,
        )
      }
    }
  })

  it('zh-CN legal pages omit web search copy', () => {
    for (const file of readdirSync(legalZh)) {
      if (!file.endsWith('.html')) continue
      const body = readFileSync(join(legalZh, file), 'utf8')
      assert.doesNotMatch(body, WEB_SEARCH_LEGAL, file)
    }
  })
})