import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  applyVisionUnavailableHint,
  buildHarnessRulesBlock,
  insertHarnessSystemMessageBeforeLastUser,
  prependHarnessSystemMessage,
  VISION_UNAVAILABLE_MARKER,
} from './inject.ts'
import {
  applyGroomProposals,
  estimateGroomTokenBudget,
  estimateTextTokens,
  mergeUnexpectedLiveRules,
  parseGroomProposals,
  planGroomMaxTokens,
} from './groom.ts'
import { applyRuleProposals, parseEvolveProposals } from './merge.ts'
import {
  buildEvolveUserPrompt,
  buildGroomUserPrompt,
  HARNESS_GROOM_SYSTEM,
} from './prompts.ts'
import {
  sessionTitleFromMessages,
  sliceUnanalyzed,
  toHarnessMessages,
} from './messages.ts'
import {
  filterRulesForAudience,
  normalizeRuleAudience,
  searchHarnessRules,
  selectRelevantHarnessRules,
} from './search.ts'
import type { HarnessChatSession, HarnessRule } from './types.ts'

describe('sliceUnanalyzed', () => {
  const msgs = [
    { role: 'user' as const, content: 'a' },
    { role: 'assistant' as const, content: 'b' },
    { role: 'user' as const, content: 'c' },
  ]

  it('returns empty when watermark catches up', () => {
    assert.deepEqual(sliceUnanalyzed(msgs, 3), [])
    assert.deepEqual(sliceUnanalyzed(msgs, 99), [])
  })

  it('returns only new messages after watermark', () => {
    assert.deepEqual(sliceUnanalyzed(msgs, 2), [
      { role: 'user', content: 'c' },
    ])
  })
})

describe('toHarnessMessages', () => {
  it('drops tool/status kinds', () => {
    const out = toHarnessMessages([
      { role: 'user', content: 'hi', kind: 'chat' },
      { role: 'assistant', content: 'tool', kind: 'tool' },
      { role: 'system', content: 'status', kind: 'status' },
      { role: 'assistant', content: 'ok', kind: 'chat' },
    ])
    assert.equal(out.length, 2)
    assert.equal(out[0]?.content, 'hi')
    assert.equal(out[1]?.content, 'ok')
  })
})

describe('buildHarnessRulesBlock / inject position', () => {
  const rules: HarnessRule[] = [
    {
      id: 'r1',
      title: '按钮文案',
      body: '优先用中文短动词',
      enabled: true,
      audience: 'studio',
      sourceSessionIds: ['s1'],
      createdAt: 1,
      updatedAt: 1,
    },
    {
      id: 'r2',
      title: '禁用',
      body: '不应出现',
      enabled: false,
      sourceSessionIds: [],
      createdAt: 1,
      updatedAt: 1,
    },
  ]

  it('includes only enabled rules', () => {
    const block = buildHarnessRulesBlock(rules)
    assert.match(block, /本机 Harness 习得规则/)
    assert.match(block, /按钮文案/)
    assert.match(block, /优先用中文短动词/)
    assert.doesNotMatch(block, /不应出现/)
    assert.doesNotMatch(block, /自动注入/)
  })

  it('inserts before last user, not at index 0', () => {
    const block = buildHarnessRulesBlock(rules)
    const messages = [
      { role: 'system', content: 'fixed prefix' },
      { role: 'user', content: 'first' },
      { role: 'assistant', content: 'ok' },
      { role: 'user', content: 'latest' },
    ]
    const next = insertHarnessSystemMessageBeforeLastUser(messages, block)
    assert.equal(next[0]?.content, 'fixed prefix')
    assert.equal(next[0]?.role, 'system')
    const harnessIdx = next.findIndex((m) =>
      m.content.includes('本机 Harness 习得规则'),
    )
    assert.ok(harnessIdx > 0)
    assert.equal(next[harnessIdx + 1]?.role, 'user')
    assert.equal(next[harnessIdx + 1]?.content, 'latest')
  })

  it('replaces prior harness system rows', () => {
    const block = buildHarnessRulesBlock(rules)
    const messages = [
      { role: 'system', content: 'fixed' },
      { role: 'system', content: '## 本机 Harness 习得规则\nold' },
      { role: 'user', content: 'hi' },
    ]
    const next = insertHarnessSystemMessageBeforeLastUser(messages, block)
    assert.equal(
      next.filter((m) => m.content.includes('本机 Harness 习得规则')).length,
      1,
    )
    assert.match(next.find((m) => m.content.includes('本机 Harness'))!.content, /按钮文案/)
  })

  it('clears harness row when block empty', () => {
    const messages = [
      { role: 'system', content: '## 本机 Harness 习得规则\nold' },
      { role: 'user', content: 'hi' },
    ]
    const next = insertHarnessSystemMessageBeforeLastUser(messages, '')
    assert.equal(next.length, 1)
    assert.equal(next[0]?.role, 'user')
  })

  it('prepend remains available but puts harness at index 0', () => {
    const block = buildHarnessRulesBlock(rules)
    const next = prependHarnessSystemMessage(
      [{ role: 'user', content: 'hi' }],
      block,
    )
    assert.equal(next.length, 2)
    assert.equal(next[0]?.role, 'system')
    assert.equal(next[1]?.content, 'hi')
  })
})

describe('applyVisionUnavailableHint', () => {
  it('inserts before last user and keeps the fixed prefix', () => {
    const messages = [
      { role: 'system', content: 'fixed prefix' },
      { role: 'user', content: 'first' },
      { role: 'assistant', content: 'ok' },
      { role: 'user', content: 'latest' },
    ]
    const next = applyVisionUnavailableHint(messages, false, 'zh-CN')
    assert.equal(next[0]?.content, 'fixed prefix')
    const hintIdx = next.findIndex((m) =>
      String(m.content).includes(VISION_UNAVAILABLE_MARKER),
    )
    assert.ok(hintIdx > 0)
    assert.equal(next[hintIdx + 1]?.role, 'user')
    assert.equal(next[hintIdx + 1]?.content, 'latest')
    assert.match(String(next[hintIdx]?.content), /不要为了看图反复调用/)
  })

  it('strips the hint when the model can read images', () => {
    const messages = [
      { role: 'system', content: 'fixed' },
      {
        role: 'system',
        content: `## ${VISION_UNAVAILABLE_MARKER}\nold`,
      },
      { role: 'user', content: 'hi' },
    ]
    const next = applyVisionUnavailableHint(messages, true, 'zh-CN')
    assert.equal(
      next.filter((m) =>
        String(m.content).includes(VISION_UNAVAILABLE_MARKER),
      ).length,
      0,
    )
    assert.equal(next[0]?.content, 'fixed')
  })
})

describe('audience normalize / filter / search', () => {
  const sessions: HarnessChatSession[] = [
    {
      id: 's-studio',
      source: 'studio',
      appId: 'a1',
      title: 't',
      messages: [],
      status: 'completed',
      createdAt: 1,
      updatedAt: 1,
      analyzedThrough: 0,
    },
    {
      id: 's-chat',
      source: 'ai-chat',
      appId: 'a2',
      title: 't2',
      messages: [],
      status: 'archived',
      createdAt: 1,
      updatedAt: 1,
      analyzedThrough: 0,
    },
  ]

  const rules: HarnessRule[] = [
    {
      id: 'r-studio',
      title: '编码缩进',
      body: '使用两个空格缩进',
      enabled: true,
      sourceSessionIds: ['s-studio'],
      createdAt: 1,
      updatedAt: 1,
    },
    {
      id: 'r-chat',
      title: '对话语气',
      body: '回复要简洁友好',
      enabled: true,
      sourceSessionIds: ['s-chat'],
      createdAt: 1,
      updatedAt: 1,
    },
    {
      id: 'r-shared',
      title: '共用偏好',
      body: '优先中文界面',
      enabled: true,
      audience: 'shared',
      sourceSessionIds: [],
      createdAt: 1,
      updatedAt: 1,
    },
  ]

  it('normalizes audience from session source', () => {
    assert.equal(
      normalizeRuleAudience(rules[0]!, sessions),
      'studio',
    )
    assert.equal(
      normalizeRuleAudience(rules[1]!, sessions),
      'ai-chat',
    )
    assert.equal(normalizeRuleAudience(rules[2]!, sessions), 'shared')
  })

  it('mixed sessions → shared', () => {
    const mixed: HarnessRule = {
      ...rules[0]!,
      sourceSessionIds: ['s-studio', 's-chat'],
    }
    assert.equal(normalizeRuleAudience(mixed, sessions), 'shared')
  })

  it('filterRulesForAudience includes shared', () => {
    const studio = filterRulesForAudience(rules, 'studio', sessions)
    assert.deepEqual(
      studio.map((r) => r.id).sort(),
      ['r-shared', 'r-studio'],
    )
    const chat = filterRulesForAudience(rules, 'ai-chat', sessions)
    assert.deepEqual(chat.map((r) => r.id).sort(), ['r-chat', 'r-shared'])
  })

  it('searchHarnessRules scores title/body', () => {
    const hits = searchHarnessRules({
      query: '缩进 空格',
      audience: 'studio',
      rules,
      sessions,
    })
    assert.equal(hits.length, 1)
    assert.equal(hits[0]?.id, 'r-studio')
  })

  it('selectRelevantHarnessRules uses recent user text', () => {
    const picked = selectRelevantHarnessRules({
      messages: [
        { role: 'user', content: '无关' },
        { role: 'assistant', content: 'ok' },
        { role: 'user', content: '请用简洁友好的语气' },
      ],
      audience: 'ai-chat',
      limit: 2,
      rules,
      sessions,
    })
    assert.ok(picked.some((r) => r.id === 'r-chat'))
  })
})

describe('parseEvolveProposals + applyRuleProposals', () => {
  it('parses fenced JSON', () => {
    const raw = '```json\n{"proposals":[{"action":"add","title":"T","body":"B"}]}\n```'
    const p = parseEvolveProposals(raw)
    assert.equal(p.length, 1)
    assert.equal(p[0]?.action, 'add')
  })

  it('dedupes exact add and merges by id', () => {
    const existing: HarnessRule[] = [
      {
        id: 'r1',
        title: '旧标题',
        body: '旧正文',
        enabled: true,
        sourceSessionIds: ['s0'],
        createdAt: 1,
        updatedAt: 1,
      },
    ]
    const next = applyRuleProposals(
      existing,
      [
        { action: 'add', title: '新', body: '新正文' },
        { action: 'add', title: '新', body: '新正文' },
        {
          action: 'merge',
          title: '旧标题加强',
          body: '新正文2',
          mergeRuleId: 'r1',
        },
        { action: 'skip', title: '', body: '' },
      ],
      's1',
      { now: 100, audience: 'studio' },
    )
    assert.equal(next.length, 2)
    const merged = next.find((r) => r.id === 'r1')
    assert.equal(merged?.body, '新正文2')
    assert.ok(merged?.sourceSessionIds.includes('s1'))
    const added = next.find((r) => r.title === '新')
    assert.ok(added)
    assert.equal(added?.audience, 'studio')
  })

  it('parse → apply writes legal category and ignores illegal', () => {
    const parsed = parseEvolveProposals(
      JSON.stringify({
        proposals: [
          {
            action: 'add',
            title: '缩进',
            body: '两个空格',
            category: 'skill',
          },
          {
            action: 'add',
            title: '语气',
            body: '简短',
            category: 'preference-typo',
          },
        ],
      }),
    )
    assert.equal(parsed[0]?.category, 'skill')
    assert.equal(parsed[1]?.category, undefined)
    const next = applyRuleProposals(parsed.length ? [] : [], parsed, 's1', {
      now: 1,
      audience: 'studio',
    })
    const skill = next.find((r) => r.title === '缩进')
    const tone = next.find((r) => r.title === '语气')
    assert.equal(skill?.category, 'skill')
    assert.equal(tone?.category, undefined)
  })
})

describe('groom proposals + token budget', () => {
  const base = (id: string, extra?: Partial<HarnessRule>): HarnessRule => ({
    id,
    title: id,
    body: `body-${id}`,
    enabled: true,
    sourceSessionIds: [id],
    createdAt: 1,
    updatedAt: 1,
    ...extra,
  })

  it('merge absorbs B into A and B is gone', () => {
    const next = applyGroomProposals(
      [base('A'), base('B', { sourceSessionIds: ['sB'] })],
      [
        {
          action: 'merge',
          id: 'B',
          mergeRuleId: 'A',
          title: '合并标题',
          body: '合并正文',
          category: 'preference',
        },
      ],
      10,
    )
    assert.equal(next.applied, 1)
    assert.equal(next.merged, 1)
    assert.equal(next.dropped, 0)
    assert.deepEqual(
      next.rules.map((r) => r.id),
      ['A'],
    )
    assert.equal(next.rules[0]?.title, '合并标题')
    assert.equal(next.rules[0]?.body, '合并正文')
    assert.equal(next.rules[0]?.category, 'preference')
    assert.ok(next.rules[0]?.sourceSessionIds.includes('sB'))
    assert.equal(next.rules[0]?.updatedAt, 10)
  })

  it('drop one keeps the rest untouched', () => {
    const a = base('A', { title: '留', body: '留正文', enabled: false })
    const b = base('B')
    const c = base('C')
    const next = applyGroomProposals([a, b, c], [{ action: 'drop', id: 'B' }], 20)
    assert.equal(next.dropped, 1)
    assert.deepEqual(
      next.rules.map((r) => r.id),
      ['A', 'C'],
    )
    const kept = next.rules.find((r) => r.id === 'A')
    assert.equal(kept?.title, '留')
    assert.equal(kept?.body, '留正文')
    assert.equal(kept?.enabled, false)
    assert.equal(kept?.updatedAt, 1)
  })

  it('unknown / illegal ids are skipped', () => {
    const next = applyGroomProposals(
      [base('A')],
      [
        { action: 'drop', id: 'missing' },
        { action: 'merge', id: 'A', mergeRuleId: 'missing' },
        {
          action: 'update',
          id: 'A',
          title: '新标题',
          category: 'constraint',
        },
      ],
      30,
    )
    assert.equal(next.applied, 1)
    assert.equal(next.rules[0]?.title, '新标题')
    assert.equal(next.rules[0]?.body, 'body-A')
    assert.equal(next.rules[0]?.category, 'constraint')
    assert.equal(next.rules[0]?.enabled, true)
    assert.deepEqual(next.rules[0]?.sourceSessionIds, ['A'])
  })

  it('empty update is not applied', () => {
    const next = applyGroomProposals(
      [base('A', { title: '旧', updatedAt: 1 })],
      [{ action: 'update', id: 'A' }],
      99,
    )
    assert.equal(next.applied, 0)
    assert.equal(next.rules[0]?.title, '旧')
    assert.equal(next.rules[0]?.updatedAt, 1)
  })

  it('mergeUnexpectedLiveRules keeps ids written after the snapshot', () => {
    const snapshot = [base('A'), base('B')]
    const next = [base('A', { title: '梳' })]
    const live = [base('A'), base('B'), base('C')]
    const merged = mergeUnexpectedLiveRules(snapshot, next, live)
    assert.deepEqual(
      merged.map((r) => r.id),
      ['A', 'C'],
    )
    assert.equal(merged[0]?.title, '梳')
  })

  it('parseGroomProposals is null on invalid JSON and drops illegal category', () => {
    assert.equal(parseGroomProposals('not-json'), null)
    assert.equal(parseGroomProposals('{"oops":[]}'), null)
    const parsed = parseGroomProposals(
      '```json\n{"proposals":[{"action":"update","id":"A","category":"nope","title":"T"}]}\n```',
    )
    assert.ok(parsed)
    assert.equal(parsed?.[0]?.category, undefined)
    assert.equal(parsed?.[0]?.title, 'T')
  })

  it('estimateTextTokens uses Han=1 and ceil(other/4)', () => {
    assert.equal(estimateTextTokens(''), 0)
    assert.equal(estimateTextTokens('规则'), 2)
    assert.equal(estimateTextTokens('abcd'), 1)
    assert.equal(estimateTextTokens('abcde'), 2)
    assert.equal(estimateTextTokens('  ab  '), 1)
    assert.equal(estimateTextTokens('规abcd'), 2)
  })

  it('planGroomMaxTokens clamps 2048–8192', () => {
    assert.equal(planGroomMaxTokens(0), 2048)
    assert.equal(planGroomMaxTokens(1), 2048)
    assert.equal(planGroomMaxTokens(12), 2160)
    assert.equal(planGroomMaxTokens(100), 8192)
  })

  it('token budget uses the same system+user strings as the LLM call', () => {
    const rules = [base('A', { title: '缩进', body: '两个空格' })]
    const budget = estimateGroomTokenBudget(rules)
    const user = buildGroomUserPrompt(rules)
    assert.equal(budget.system, HARNESS_GROOM_SYSTEM)
    assert.equal(budget.user, user)
    assert.equal(
      budget.inputTokens,
      estimateTextTokens(HARNESS_GROOM_SYSTEM) + estimateTextTokens(user),
    )
    assert.equal(budget.outputTokens, planGroomMaxTokens(1))
    assert.match(user, /id=A/)
    assert.match(user, /category=未分类/)
  })

  it('evolve existing-rules block includes category', () => {
    const prompt = buildEvolveUserPrompt({
      delta: [{ role: 'user', content: 'hi' }],
      existingRules: [base('A', { category: 'skill' })],
    })
    assert.match(prompt, /category=skill/)
  })

  it('groomHarnessRules errors on invalid or empty proposals without writing', async () => {
    const { groomHarnessRules } = await import('./groom.ts')
    const rules = [base('A')]
    const invalid = await groomHarnessRules({
      rules,
      distill: async () => 'not-json',
    })
    assert.equal(invalid.analyzed, false)
    assert.ok(invalid.error)

    const empty = await groomHarnessRules({
      rules,
      distill: async () => '{"proposals":[]}',
    })
    assert.equal(empty.analyzed, false)
    assert.ok(empty.error)

    const unknown = await groomHarnessRules({
      rules,
      distill: async () => '{"proposals":[{"action":"drop","id":"nope"}]}',
    })
    assert.equal(unknown.analyzed, false)
    assert.ok(unknown.error)
  })
})

describe('sessionTitleFromMessages', () => {
  it('uses first user message', () => {
    assert.equal(
      sessionTitleFromMessages([
        { role: 'assistant', content: 'x' },
        { role: 'user', content: '做一个待办' },
      ]),
      '做一个待办',
    )
  })
})

describe('resolveAiChatReportMeta', () => {
  it('prefers explicit usage/model over host app fields', async () => {
    const { resolveAiChatReportMeta } = await import('./sessionOps.ts')
    const meta = resolveAiChatReportMeta(
      {
        usage: { promptTokens: 1, completionTokens: 2, totalTokens: 3 },
        model: 'from-bridge',
      },
      {
        name: 'AI 对话',
        sessionUsage: { promptTokens: 9, completionTokens: 9, totalTokens: 18 },
        sessionModel: 'from-host',
        sessionProviderId: 'official',
      },
    )
    assert.equal(meta.model, 'from-bridge')
    assert.equal(meta.usage?.totalTokens, 3)
    assert.equal(meta.providerId, 'official')
    assert.equal(meta.appName, 'AI 对话')
  })
})

describe('archiveStudioSession', () => {
  it('clears pendingContinue and pendingAsk on new chat', async () => {
    const { archiveStudioSession } = await import('./sessionOps.ts')
    const app = {
      id: 'app-1',
      name: 't',
      description: '',
      files: {},
      entry: 'index.html',
      messages: [],
      createdAt: 1,
      updatedAt: 1,
      pendingAsk: { question: '先这样？', askedAt: 1 },
      pendingContinue: {
        reason: 'incomplete' as const,
        lastUserPrompt: '做一个本地待办',
        stoppedAt: 1,
      },
    }
    const { nextApp } = await archiveStudioSession(app)
    assert.equal(nextApp.pendingAsk, null)
    assert.equal(nextApp.liveAsk, null)
    assert.equal(nextApp.pendingContinue, null)
    assert.equal(nextApp.sessionDiagnostics, null)
  })
})
