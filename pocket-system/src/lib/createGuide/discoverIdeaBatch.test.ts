import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  DISCOVER_IDEA_BATCH_COUNT,
  DISCOVER_IDEA_BATCH_SYSTEM,
  DISCOVER_IDEA_BATCH_SYSTEM_EN,
  DISCOVER_IDEA_MAX_TOKENS,
  buildDiscoverBatchUserMessage,
  discoverIdeaBatchesUsed,
  generateDiscoverIdeaBatch,
  parseDiscoverIdeaBatch,
  resetDiscoverIdeaSession,
} from './discoverIdeaBatch.ts'
import { hasRemixLayoutPreview, homeRemixSeedPrompt, homeRemixUserPrompt } from './homeRemix.ts'

const here = dirname(fileURLToPath(import.meta.url))

function read(rel: string) {
  return readFileSync(join(here, rel), 'utf8')
}

const FOUR_IDEAS = JSON.stringify({
  ideas: [
    { title: '残局速记', goal: '本地象棋残局，点选走子，可悔棋重开。', category: 'games' },
    { title: '通勤清单', goal: '出门前勾选钥匙证件，数据只留这台手机。', category: 'life' },
    { title: '周预算条', goal: '记下本周额度与已花，超了就标出来。', category: 'finance' },
    { title: '单词三选', goal: '家长出词，三个选项点选，记下连对。', category: 'learn' },
  ],
})

describe('discover idea batch', () => {
  afterEach(() => {
    resetDiscoverIdeaSession()
  })

  it('keeps a fixed system prefix and puts exclude titles on the user turn', () => {
    const user = buildDiscoverBatchUserMessage({
      locale: 'zh-CN',
      excludeTitles: ['残局速记', '通勤清单'],
    })
    assert.match(DISCOVER_IDEA_BATCH_SYSTEM, /正好 4 条/)
    assert.match(DISCOVER_IDEA_BATCH_SYSTEM, /不要默认做成限时/)
    assert.match(DISCOVER_IDEA_BATCH_SYSTEM, /不要默认做成必须会说话/)
    assert.doesNotMatch(DISCOVER_IDEA_BATCH_SYSTEM, /能离线玩或用/)
    assert.doesNotMatch(DISCOVER_IDEA_BATCH_SYSTEM, /残局速记|通勤清单|不要再用这些标题/)
    assert.match(user, /不要再用这些标题：残局速记 \/ 通勤清单/)
    const ideaSystem = read('./generateIdea.ts')
    assert.match(ideaSystem, /CREATE_IDEA_SYSTEM = `你为随造轻应用想一条/)
    assert.doesNotMatch(ideaSystem, /ideas":\[/)
    const en = buildDiscoverBatchUserMessage({
      locale: 'en',
      excludeTitles: ['Clip box'],
    })
    assert.match(en, /Do not reuse these titles: Clip box/)
    assert.doesNotMatch(en, /不要再用/)
    assert.match(DISCOVER_IDEA_BATCH_SYSTEM_EN, /Write every title and goal in English/)
    assert.doesNotMatch(DISCOVER_IDEA_BATCH_SYSTEM_EN, /你为随造/)
  })

  it('parses four ideas from one JSON object', () => {
    const items = parseDiscoverIdeaBatch(FOUR_IDEAS)
    assert.equal(items.length, DISCOVER_IDEA_BATCH_COUNT)
    assert.equal(items[0]?.title, '残局速记')
    assert.equal(items[0]?.category, 'games')
    assert.equal(hasRemixLayoutPreview(items[0]!), false)
    assert.equal(homeRemixUserPrompt(items[0]!, 'zh-CN'), '本地象棋残局，点选走子，可悔棋重开。')
    assert.match(homeRemixSeedPrompt(items[0]!, 'zh-CN'), /^请做一个轻量本地应用：/)
    assert.equal(
      homeRemixSeedPrompt(items[0]!, 'zh-CN'),
      `请做一个轻量本地应用：${homeRemixUserPrompt(items[0]!, 'zh-CN')}。`,
    )
    assert.doesNotMatch(
      homeRemixSeedPrompt(items[0]!, 'zh-CN'),
      /localStorage|read_platform_example/,
    )
    assert.match(homeRemixSeedPrompt(items[0]!, 'en'), /^Make a light local app:/)
  })

  it('calls complete once per batch and keeps generating past three batches', async () => {
    let calls = 0
    const complete = async () => {
      calls += 1
      return FOUR_IDEAS
    }
    const first = await generateDiscoverIdeaBatch({ locale: 'zh-CN', complete })
    assert.equal(first.length, 4)
    assert.equal(calls, 1)
    await generateDiscoverIdeaBatch({ locale: 'zh-CN', complete })
    await generateDiscoverIdeaBatch({ locale: 'zh-CN', complete })
    const fourth = await generateDiscoverIdeaBatch({ locale: 'zh-CN', complete })
    assert.equal(calls, 4)
    assert.equal(fourth.length, 4)
    assert.equal(discoverIdeaBatchesUsed(), 4)
    const src = read('./discoverIdeaBatch.ts')
    assert.doesNotMatch(src, /idea_batch_capped|DISCOVER_IDEA_BATCH_LIMIT/)
  })

  it('caps maxTokens and does not loop single-idea completions', () => {
    const src = read('./discoverIdeaBatch.ts')
    assert.match(src, /maxTokens:\s*DISCOVER_IDEA_MAX_TOKENS/)
    assert.equal(DISCOVER_IDEA_MAX_TOKENS, 512)
    assert.match(src, /thinking:\s*'disabled'/)
    assert.equal((src.match(/await complete\(/g) || []).length, 1)
    assert.doesNotMatch(src, /generateCreateIdea/)
    assert.doesNotMatch(src, /for \(let i = 0; i < DISCOVER_IDEA_BATCH_COUNT/)
  })

  it('uses the English batch system when locale is en', async () => {
    const seen: string[] = []
    const items = await generateDiscoverIdeaBatch({
      locale: 'en',
      complete: async ({ messages }) => {
        seen.push(String(messages[0]?.content || ''))
        return FOUR_IDEAS
      },
    })
    assert.equal(items.length, 4)
    assert.deepEqual(seen, [DISCOVER_IDEA_BATCH_SYSTEM_EN])
  })
})
