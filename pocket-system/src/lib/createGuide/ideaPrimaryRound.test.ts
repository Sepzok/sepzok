import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  buildIdeaPrimaryRoundUserMessage,
  generateIdeaPrimaryRound,
} from './ideaPrimaryRound.ts'

describe('ideaPrimaryRound', () => {
  it('primary round user message has the primary and no 辅方向', () => {
    const user = buildIdeaPrimaryRoundUserMessage({
      locale: 'zh-CN',
      primaryLabel: '通勤',
      notes: '早上地铁用',
    })
    assert.match(user, /主方向：通勤/)
    assert.doesNotMatch(user, /辅方向/)
    assert.doesNotMatch(user, /候选方向词/)
    assert.match(user, /早上地铁用/)
  })

  it('keeps the primary idea when required fusion misses a label', async () => {
    const idea = await generateIdeaPrimaryRound({
      locale: 'zh-CN',
      primaryLabel: '通勤',
      manualSecondaries: ['露营'],
      allowRandomJudge: false,
      complete: async (call) => {
        const user = String(
          call.messages.find((row) => row.role === 'user')?.content ?? '',
        )
        if (user.includes('方向词')) {
          return JSON.stringify({ title: '地铁清单', goal: '记下一站要做什么' })
        }
        return JSON.stringify({ title: '地铁清单', goal: '记下一站要做什么' })
      },
    })
    assert.equal(idea.title, '地铁清单')
    assert.equal(idea.manualFusionFailed, true)
    assert.doesNotMatch(`${idea.title}\n${idea.goal}`, /露营/)
  })
})