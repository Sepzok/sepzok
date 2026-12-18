import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import type { ChatMessage } from '../../types'
import {
  FOLLOW_UP_HISTORY_SEED_ID,
  historyToLlm,
  historyToNativeRows,
  historyWindowSummaryCap,
  seedFollowUpHistory,
} from './history.ts'
import { CONVERSATION_SUMMARY_HEAD } from './compactCheckpoint.ts'

function msg(
  partial: Pick<ChatMessage, 'role' | 'content'> &
    Partial<Pick<ChatMessage, 'kind' | 'id'>>,
): ChatMessage {
  return {
    id: partial.id || crypto.randomUUID(),
    createdAt: Date.now(),
    ...partial,
  }
}

describe('historyToLlm', () => {
  it('keeps user/assistant chat messages and omits transcript kinds', () => {
    const messages: ChatMessage[] = [
      msg({ role: 'user', content: '做一个待办', kind: 'chat' }),
      msg({ role: 'system', content: '第 1 轮', kind: 'status' }),
      msg({ role: 'assistant', content: '先读文件', kind: 'assistant' }),
      msg({ role: 'assistant', content: '逐步推理…', kind: 'thinking' }),
      msg({ role: 'assistant', content: '→ read_file', kind: 'tool' }),
      msg({
        role: 'system',
        content: 'prompt 1 · completion 2 · total 3',
        kind: 'usage',
      }),
      msg({ role: 'assistant', content: '用浅色还是深色？', kind: 'ask' }),
      msg({
        role: 'assistant',
        content: '要把应用放到主屏幕吗？',
        kind: 'prompt',
      }),
      msg({ role: 'user', content: '浅色', kind: 'chat' }),
      msg({ role: 'assistant', content: '已完成待办', kind: 'chat' }),
      msg({ role: 'user', content: '旧数据无 kind' }),
      msg({ role: 'assistant', content: '旧助手回复' }),
      msg({ role: 'user', content: '出个点子', kind: 'idea' }),
      msg({ role: 'assistant', content: '喝水提醒', kind: 'idea' }),
      msg({ role: 'user', content: '选偏好', kind: 'prefs' }),
      msg({ role: 'assistant', content: '轻应用 · 简洁', kind: 'prefs' }),
      msg({ role: 'assistant', content: '复述 + 大约 3 分钟', kind: 'brief' }),
      msg({ role: 'assistant', content: '想做什么应用', kind: 'category' }),
      msg({
        role: 'system',
        content: '记花销\n记一笔\n按月翻页\n已改计划',
        kind: 'plan',
      }),
      msg({
        role: 'system',
        content: '记花销\n记一笔\n按月翻页\n已改计划',
        kind: 'status',
      }),
    ]

    const out = historyToLlm(messages)
    assert.deepEqual(
      out.map((m) => m.content),
      [
        '做一个待办',
        '用浅色还是深色？',
        '浅色',
        '已完成待办',
        '旧数据无 kind',
        '旧助手回复',
      ],
    )
  })

  it('keeps a prefs choice snapshot sticky and folds later prefs into one', () => {
    const first = msg({
      id: 'p1',
      role: 'user',
      content: '浅色 简洁',
      kind: 'choice',
    })
    first.choiceSource = 'prefs'
    first.choiceSnapshot = [
      { id: 'surface', label: '浅色', dimLabel: '配色' },
      { id: 'look', label: '简洁', dimLabel: '风格' },
    ]
    const second = msg({
      id: 'p2',
      role: 'user',
      content: '配色：深色',
      kind: 'choice',
    })
    second.choiceSource = 'prefs'
    second.choiceSnapshot = [
      { id: 'surface', label: '深色', dimLabel: '配色' },
      { id: 'look', label: '简洁', dimLabel: '风格' },
    ]
    const out = historyToLlm(
      [
        first,
        second,
        msg({ role: 'user', content: '做记账', kind: 'chat' }),
        msg({ role: 'assistant', content: '先搭', kind: 'chat' }),
        msg({ role: 'user', content: '再深一点', kind: 'chat' }),
        msg({ role: 'assistant', content: '好', kind: 'chat' }),
      ],
      { recentLimit: 2 },
    )
    const prefs = out.filter(
      (row) => typeof row.content === 'string' && String(row.content).includes('配色'),
    )
    assert.equal(prefs.length, 1)
    assert.match(String(prefs[0]?.content), /深色/)
    assert.doesNotMatch(String(prefs[0]?.content), /浅色 简洁/)
    assert.equal(
      out.filter((row) => row.content === '做记账').length,
      0,
    )
    assert.ok(out.some((row) => row.content === '再深一点'))
    assert.doesNotMatch(
      out.map((row) => String(row.content)).join('\n'),
      /选偏好/,
    )
  })

  it('keeps a named use-idea choice and does not treat the skip label as the pick', () => {
    const confirm = msg({
      id: 'use',
      role: 'user',
      content: '就用这个：喝水提醒',
      kind: 'choice',
    })
    confirm.choiceSource = 'idea'
    const caps = msg({
      id: 'cap',
      role: 'user',
      content: '文字识别',
      kind: 'choice',
    })
    caps.choiceSource = 'capability'
    caps.choiceSnapshot = [{ id: 'cap:ocr', label: '文字识别', dimLabel: '能力' }]
    const out = historyToLlm([
      msg({
        id: 'idea-a',
        role: 'assistant',
        content: '喝水提醒\n每两小时提醒喝水',
        kind: 'idea',
      }),
      msg({
        id: 'idea-b',
        role: 'assistant',
        content: '记账本\n记下每天花销',
        kind: 'idea',
      }),
      caps,
      confirm,
    ])
    const blob = out.map((row) => String(row.content)).join('\n')
    assert.match(blob, /就用这个：喝水提醒/)
    assert.match(blob, /文字识别/)
    assert.doesNotMatch(blob, /^就用这个$/m)
    assert.doesNotMatch(blob, /记下每天花销/)
  })

  it('feeds a combined scope snapshot as one prefs-style block', () => {
    const scope = msg({
      id: 'scope',
      role: 'user',
      content: '财经 · 收支 文字识别 浅色',
      kind: 'choice',
    })
    scope.choiceSource = 'scope'
    scope.choiceSnapshot = [
      { id: 'cat:finance', label: '财经 · 收支', dimLabel: '用途' },
      { id: 'cap:ocr', label: '文字识别', dimLabel: '能力' },
      { id: 'surface', label: '浅色', dimLabel: '配色' },
    ]
    const out = historyToLlm([
      msg({ role: 'user', content: '出个点子', kind: 'chat' }),
      scope,
    ])
    const blob = out.map((row) => String(row.content)).join('\n')
    assert.match(blob, /用途：财经 · 收支/)
    assert.match(blob, /能力：文字识别/)
    assert.match(blob, /配色：浅色/)
  })

  it('does not clip a long dropped user chat to 80 chars', () => {
    const long = `做一个很长的记账本需求${'，还要按月分类'.repeat(12)}`
    assert.ok(long.length > 80)
    const out = historyToLlm(
      [
        msg({ role: 'user', content: long, kind: 'chat' }),
        msg({ role: 'assistant', content: '先搭', kind: 'chat' }),
        msg({ role: 'user', content: '颜色深一点', kind: 'chat' }),
        msg({ role: 'assistant', content: '好', kind: 'chat' }),
      ],
      { recentLimit: 2 },
    )
    const note = String(out[0]?.content)
    assert.match(note, /做一个很长的记账本需求/)
    assert.ok(!note.includes(`${long.slice(0, 80)}…`) || note.includes('按月分类'))
    assert.match(note, /按月分类/)
  })

  it('excludes system role even with kind chat', () => {
    const out = historyToLlm([
      msg({ role: 'system', content: '不应回喂', kind: 'chat' }),
      msg({ role: 'user', content: 'hello', kind: 'chat' }),
    ])
    assert.equal(out.length, 1)
    assert.equal(out[0].content, 'hello')
  })

  it('does not keep the first user as a live message outside the recent window', () => {
    const pinned = msg({
      id: 'goal',
      role: 'user',
      content: '初始目标：做记账',
      kind: 'chat',
    })
    const middle: ChatMessage[] = []
    for (let i = 0; i < 20; i++) {
      middle.push(
        msg({
          id: `u${i}`,
          role: 'user',
          content: `中间 ${i}`,
          kind: 'chat',
        }),
      )
      middle.push(
        msg({
          id: `a${i}`,
          role: 'assistant',
          content: `答 ${i}`,
          kind: 'chat',
        }),
      )
    }
    const out = historyToLlm([pinned, ...middle], { recentLimit: 4 })
    const liveUsers = out
      .filter((m) => m.role === 'user')
      .map((m) => m.content)
      .filter(
        (c) =>
          typeof c === 'string' && !String(c).startsWith(CONVERSATION_SUMMARY_HEAD),
      )
    assert.ok(!liveUsers.includes('初始目标：做记账'))
    assert.deepEqual(liveUsers, ['中间 18', '中间 19'])
    const assistants = out.filter((m) => m.role === 'assistant').map((m) => m.content)
    assert.deepEqual(assistants, ['答 18', '答 19'])
    const note = String(out[0].content)
    assert.match(note, new RegExp(CONVERSATION_SUMMARY_HEAD))
    assert.match(note, /不是新的用户要求/)
    assert.match(note, /初始目标：做记账/)
    assert.doesNotMatch(note, /【继续未完成的任务】/)
    assert.equal(out[out.length - 1].content, '答 19')
  })

  it('keeps a short follow-up as the last real user and notes the older goal', () => {
    const out = historyToLlm(
      [
        msg({ role: 'user', content: '做一个浅色记账本，首页三列', kind: 'chat' }),
        msg({ role: 'assistant', content: '先搭骨架', kind: 'chat' }),
        msg({ role: 'user', content: '颜色再深一点', kind: 'chat' }),
      ],
      { recentLimit: 2 },
    )
    const lastUser = [...out].reverse().find((m) => m.role === 'user')
    assert.equal(lastUser?.content, '颜色再深一点')
    assert.match(String(out[0].content), new RegExp(CONVERSATION_SUMMARY_HEAD))
    assert.match(String(out[0].content), /做一个浅色记账本/)
    assert.match(String(out[0].content), /不是新的用户要求/)
  })

  it('folds dropped turns into a conversation summary with file index, not bodies', () => {
    const body = 'UNIQUE_WINDOW_FILE_BODY_MARKER'
    const messages: ChatMessage[] = []
    for (let i = 0; i < 6; i++) {
      messages.push(
        msg({
          role: 'user',
          content: i === 0 ? '给笔记打色标再一键重排' : `补充 ${i}`,
          kind: 'chat',
        }),
        msg({ role: 'assistant', content: `答 ${i}`, kind: 'chat' }),
      )
    }
    const out = historyToLlm(messages, {
      recentLimit: 2,
      files: {
        'index.html': `<!doctype html><title>ok</title>${body}`,
        'main.js': `export const n = ${JSON.stringify(body)}\n`,
      },
      entry: 'index.html',
      taskBrief: '目标：色标笔记',
      cap: 2_000,
    })
    const note = String(out[0]?.content)
    assert.match(note, new RegExp(CONVERSATION_SUMMARY_HEAD))
    assert.match(note, /给笔记打色标再一键重排/)
    assert.match(note, /色标笔记/)
    assert.match(note, /工作区：入口 index.html/)
    assert.match(note, /index.html/)
    assert.match(note, /main.js/)
    assert.doesNotMatch(note, /UNIQUE_WINDOW_FILE_BODY_MARKER/)
    assert.doesNotMatch(note, /【继续未完成的任务】/)
    assert.equal(out[out.length - 1]?.content, '答 5')
  })

  it('shrinks the dropped summary when the pack budget is tight', () => {
    assert.equal(historyWindowSummaryCap(2_400), 840)
    assert.ok(historyWindowSummaryCap(80_000) <= 8_000)
  })

  it('does not duplicate when the whole thread fits the window', () => {
    const messages = [
      msg({ id: '1', role: 'user', content: 'goal', kind: 'chat' }),
      msg({ id: '2', role: 'assistant', content: 'ok', kind: 'chat' }),
    ]
    const out = historyToLlm(messages, { recentLimit: 10 })
    assert.deepEqual(
      out.map((m) => m.content),
      ['goal', 'ok'],
    )
  })

  it('maps user attachments to multimodal parts', () => {
    const png =
      'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='
    const out = historyToLlm([
      {
        id: 'u1',
        role: 'user',
        content: '看图',
        createdAt: Date.now(),
        kind: 'chat',
        attachments: [{ id: 'a1', mime: 'image/png', dataUrl: png }],
      },
    ])
    assert.equal(out.length, 1)
    assert.ok(Array.isArray(out[0]!.content))
    const parts = out[0]!.content as Array<{ type: string }>
    assert.ok(parts.some((p) => p.type === 'text'))
    assert.ok(parts.some((p) => p.type === 'image_url'))
  })

  it('flattens native rows to strings', () => {
    const prefs = msg({
      id: 'p1',
      role: 'user',
      content: '浅色 简洁',
      kind: 'choice',
    })
    prefs.choiceSource = 'prefs'
    prefs.choiceSnapshot = [
      { id: 'surface', label: '浅色', dimLabel: '配色' },
    ]
    const rows = historyToNativeRows([
      prefs,
      msg({ role: 'user', content: '做一个待办', kind: 'chat' }),
      msg({ role: 'assistant', content: '好', kind: 'chat' }),
    ])
    assert.equal(rows[0]?.role, 'user')
    assert.match(rows[0]?.content || '', /浅色/)
    assert.deepEqual(rows.slice(1), [
      { role: 'user', content: '做一个待办' },
      { role: 'assistant', content: '好' },
    ])
  })
})

describe('seedFollowUpHistory', () => {
  const prior =
    'Tag Ripple: color-code notes then one-tap rearrange'

  it('keeps live chat when the session already has a real user task', () => {
    const messages = [
      msg({ role: 'user', content: prior, kind: 'chat' }),
      msg({ role: 'assistant', content: '先列文件', kind: 'chat' }),
    ]
    const out = seedFollowUpHistory({
      messages,
      leaseLastUserPrompt: '别的需求',
    })
    assert.equal(out, messages)
    assert.equal(
      out.some((m) => m.id === FOLLOW_UP_HISTORY_SEED_ID),
      false,
    )
  })

  it('folds lease context when chat has no real task', () => {
    const onlyContinue = seedFollowUpHistory({
      messages: [msg({ role: 'user', content: 'continue', kind: 'chat' })],
      leaseLastUserPrompt: prior,
      taskBrief: '目标：色标笔记',
    })
    const emptyChat = seedFollowUpHistory({
      messages: [],
      leaseLastUserPrompt: prior,
      taskBrief: '目标：色标笔记',
    })
    for (const out of [onlyContinue, emptyChat]) {
      assert.equal(out.length, 1)
      assert.equal(out[0]?.id, FOLLOW_UP_HISTORY_SEED_ID)
      assert.match(String(out[0]?.content), new RegExp(CONVERSATION_SUMMARY_HEAD))
      assert.match(
        String(out[0]?.content),
        /Tag Ripple: color-code notes then one-tap rearrange/,
      )
      assert.match(String(out[0]?.content), /不是新的用户要求/)
      assert.doesNotMatch(String(out[0]?.content), /【继续未完成的任务】/)
    }
  })

  it('seeds a same-app new session from the workspace file index', () => {
    const body = 'UNIQUE_TAG_RIPPLE_BODY_MARKER'
    const out = seedFollowUpHistory({
      messages: [],
      files: {
        'index.html': `<!doctype html><title>ok</title>${body}`,
        'main.js': `export function colorNotes() { return ${JSON.stringify(body)} }\n`,
        'styles.css': 'body{margin:0}\n',
      },
      entry: 'index.html',
      emptyStarter: false,
    })
    assert.equal(out.length, 1)
    assert.equal(out[0]?.id, FOLLOW_UP_HISTORY_SEED_ID)
    const text = String(out[0]?.content)
    assert.match(text, new RegExp(CONVERSATION_SUMMARY_HEAD))
    assert.match(text, /不是新的用户要求/)
    assert.match(text, /工作区：入口 index.html/)
    assert.match(text, /index.html/)
    assert.match(text, /main.js/)
    assert.match(text, /styles.css/)
    assert.doesNotMatch(text, /UNIQUE_TAG_RIPPLE_BODY_MARKER/)
    assert.doesNotMatch(text, /【继续未完成的任务】/)
  })

  it('leaves an empty-starter first create without prior work empty', () => {
    const messages: ChatMessage[] = []
    const out = seedFollowUpHistory({
      messages,
      files: {
        'index.html': '<main id="app" data-pocket-empty-starter="1"><h1>x</h1><p>hint</p></main>',
        'main.js': "console.log('Sepzok app ready')\n",
        'styles.css': 'body{margin:0}\n',
      },
      entry: 'index.html',
      emptyStarter: true,
    })
    assert.equal(out, messages)
    assert.equal(out.length, 0)
  })
})

describe('historyToLlm idea discuss', () => {
  it('appends the current idea at the history tail without putting the title in the system prefix', async () => {
    const { createEmptyApp } = await import('../db.ts')
    const { AGENT_SYSTEM_PROMPT } = await import('./prompts/appAgent.ts')
    const { AGENT_SYSTEM_PROMPT_EN } = await import('./prompts/appAgent.en.ts')
    const { getLocale, setLocaleForTests } = await import('../i18n/runtime.ts')
    const { IDEA_DISCUSS_HINT_HEAD_ZH } = await import('../studio/ideaDiscuss.ts')
    const files = createEmptyApp('测试应用').files
    const messages: ChatMessage[] = [
      msg({
        id: 'idea-1',
        role: 'assistant',
        content: '喝水提醒\n每两小时提醒喝水',
        kind: 'idea',
      }),
      msg({ role: 'user', content: '加个倒计时', kind: 'chat' }),
    ]
    const prev = getLocale()
    setLocaleForTests('zh-CN')
    try {
      const out = historyToLlm(messages, { files })
      const last = out[out.length - 1]
      assert.equal(last?.role, 'user')
      assert.ok(String(last?.content).includes(IDEA_DISCUSS_HINT_HEAD_ZH))
      assert.match(String(last?.content), /喝水提醒/)
      assert.match(String(last?.content), /update_idea/)
      assert.doesNotMatch(AGENT_SYSTEM_PROMPT, /喝水提醒/)
      assert.doesNotMatch(AGENT_SYSTEM_PROMPT_EN, /喝水提醒/)
      const native = historyToNativeRows(messages, { files })
      assert.equal(native[native.length - 1]?.role, 'user')
      assert.match(String(native[native.length - 1]?.content), /喝水提醒/)
    } finally {
      setLocaleForTests(prev)
    }
  })
})
