import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { emptyDoc } from '../doc/ops.ts'
import { DRAW_SYSTEM_PROMPT } from './systemPrompt.ts'
import { CONTINUE_TEXT, resolveMode, resumeUserText, runAgent, TOOL_ROUNDS } from './loop.ts'

describe('runAgent history', () => {
  it('routes local prompts without asking the user to pick a mode', () => {
    const doc = emptyDoc({ width: 32, height: 32 })
    assert.equal(resolveMode('auto', '圆形红图标', doc, true), 'local')
    assert.equal(resolveMode('auto', '做一张赛博朋克海报', doc, true), 'llm')
    assert.equal(resolveMode('auto', '油画红苹果', doc, true), 'llm')
    assert.equal(resolveMode('llm', '圆形红图标', doc, true), 'llm')
  })

  it('asks to connect AI instead of 没听懂 when painting without a model', async () => {
    const doc = emptyDoc({ width: 32, height: 32 })
    assert.equal(resolveMode('auto', '铺暗部', doc, false), 'local')
    const events: string[] = []
    const next = await runAgent({
      text: '铺暗部',
      doc,
      mode: 'auto',
      onEvent: (e) => {
        if (e.kind === 'error' || e.kind === 'assistant') events.push(e.text)
      },
    })
    assert.equal(next, doc)
    assert.ok(events.some((t) => t.includes('连接 AI')))
    assert.equal(events.some((t) => t.includes('没听懂')), false)
  })

  it('still applies icon commands that start with 画个 when no model is connected', async () => {
    const doc = emptyDoc({ width: 32, height: 32 })
    const events: string[] = []
    const next = await runAgent({
      text: '画个圆形红图标',
      doc,
      mode: 'auto',
      onEvent: (e) => {
        if (e.kind === 'error' || e.kind === 'assistant') events.push(e.text)
      },
    })
    assert.equal(next.layers[0]!.shapes.length, 1)
    assert.equal(next.layers[0]!.shapes[0]!.kind, 'ellipse')
    assert.equal(events.some((t) => t.includes('连接 AI')), false)
  })

  it('tells the model to paint_subject and not generate a whole image', () => {
    assert.match(DRAW_SYSTEM_PROMPT, /paint_subject/)
    assert.match(DRAW_SYSTEM_PROMPT, /form/)
    assert.match(DRAW_SYSTEM_PROMPT, /apple 不要 blob/)
    assert.match(DRAW_SYSTEM_PROMPT, /ground/)
    assert.match(DRAW_SYSTEM_PROMPT, /lightAngle/)
    assert.match(DRAW_SYSTEM_PROMPT, /tighten_edge/)
    assert.match(DRAW_SYSTEM_PROMPT, /refine_subject/)
    assert.match(DRAW_SYSTEM_PROMPT, /adjust_subject/)
    assert.doesNotMatch(DRAW_SYSTEM_PROMPT, /image_generate/)
  })

  it('attaches a preview after paint_subject', async () => {
    const seen: unknown[] = []
    let round = 0
    await runAgent({
      text: '画个苹果',
      doc: emptyDoc({ width: 64, height: 64 }),
      mode: 'llm',
      attachPreview: true,
      chat: async (messages) => {
        seen.push(messages)
        round += 1
        if (round === 1) {
          return {
            role: 'assistant',
            tool_calls: [
              {
                id: 'p1',
                type: 'function',
                function: {
                  name: 'paint_subject',
                  arguments: JSON.stringify({
                    x: 8,
                    y: 8,
                    w: 40,
                    h: 40,
                    local: '#c23a2b',
                    form: 'blob',
                  }),
                },
              },
            ],
          }
        }
        return { role: 'assistant', content: '好' }
      },
      onEvent: () => {},
    })
    const second = seen[1] as Array<{ role: string; content?: unknown }>
    assert.ok(second)
    const hasPreview = second.some((row) => {
      if (row.role !== 'user' || !Array.isArray(row.content)) return false
      return row.content.some(
        (part: { type?: string; image_url?: { url?: string } }) =>
          part.type === 'image_url' && String(part.image_url?.url || '').includes('data:image/png'),
      )
    })
    assert.ok(hasPreview)
  })

  it('rejects a second refine_subject in the same turn', async () => {
    const events: string[] = []
    let round = 0
    await runAgent({
      text: '画个苹果',
      doc: emptyDoc({ width: 64, height: 64 }),
      mode: 'llm',
      chat: async () => {
        round += 1
        if (round === 1) {
          return {
            role: 'assistant',
            tool_calls: [
              {
                id: 'p1',
                type: 'function',
                function: {
                  name: 'paint_subject',
                  arguments: JSON.stringify({
                    x: 8,
                    y: 8,
                    w: 40,
                    h: 40,
                    local: '#c23a2b',
                    form: 'blob',
                  }),
                },
              },
            ],
          }
        }
        if (round === 2) {
          return {
            role: 'assistant',
            tool_calls: [
              {
                id: 'r1',
                type: 'function',
                function: { name: 'refine_subject', arguments: '{"action":"tighten_edge"}' },
              },
              {
                id: 'r2',
                type: 'function',
                function: { name: 'refine_subject', arguments: '{"action":"lift_light"}' },
              },
            ],
          }
        }
        return { role: 'assistant', content: '好' }
      },
      onEvent: (e) => {
        if (e.kind === 'error') events.push(e.text)
      },
    })
    assert.ok(events.some((t) => t.includes('这轮已经提过一次')))
  })

  it('rejects a third adjust_subject in the same turn', async () => {
    const events: string[] = []
    let round = 0
    await runAgent({
      text: '画个苹果',
      doc: emptyDoc({ width: 64, height: 64 }),
      mode: 'llm',
      chat: async () => {
        round += 1
        if (round === 1) {
          return {
            role: 'assistant',
            tool_calls: [
              {
                id: 'p1',
                type: 'function',
                function: {
                  name: 'paint_subject',
                  arguments: JSON.stringify({
                    x: 8,
                    y: 8,
                    w: 40,
                    h: 40,
                    local: '#c23a2b',
                    form: 'apple',
                  }),
                },
              },
            ],
          }
        }
        if (round === 2) {
          return {
            role: 'assistant',
            tool_calls: [
              {
                id: 'a1',
                type: 'function',
                function: { name: 'adjust_subject', arguments: '{"part":"stem","op":"attach"}' },
              },
              {
                id: 'a2',
                type: 'function',
                function: { name: 'adjust_subject', arguments: '{"part":"leaf","op":"attach"}' },
              },
              {
                id: 'a3',
                type: 'function',
                function: { name: 'adjust_subject', arguments: '{"part":"body","op":"calm"}' },
              },
            ],
          }
        }
        return { role: 'assistant', content: '好' }
      },
      onEvent: (e) => {
        if (e.kind === 'error') events.push(e.text)
      },
    })
    assert.ok(events.some((t) => t.includes('这轮已经调过两次部件')))
  })

  it('includes prior turns and the current snapshot', async () => {
    const doc = emptyDoc({ width: 16, height: 16 })
    const seen: unknown[] = []
    await runAgent({
      text: '加点红',
      doc,
      mode: 'llm',
      history: [
        { role: 'user', text: '先画个圆' },
        { role: 'assistant', text: '已按口令改画稿。' },
      ],
      chat: async (messages) => {
        seen.push(messages)
        return { role: 'assistant', content: '好的' }
      },
      onEvent: () => {},
    }).catch(() => {})
    const first = seen[0] as Array<{ role: string; content?: unknown }>
    assert.ok(first)
    const roles = first.map((row) => row.role)
    assert.ok(roles.includes('system'))
    assert.equal(first.some((row) => row.role === 'user' && row.content === '先画个圆'), true)
    assert.equal(
      first.some(
        (row) =>
          row.role === 'user' &&
          typeof row.content === 'string' &&
          String(row.content).includes('当前画稿') &&
          String(row.content).includes('加点红'),
      ),
      true,
    )
    assert.equal(
      first.filter((row) => typeof row.content === 'string' && String(row.content).includes('当前画稿')).length,
      1,
    )
  })

  it('asks to continue after the tool-round cap', async () => {
    const events: Array<{ kind: string; text: string }> = []
    let rounds = 0
    await runAgent({
      text: '画个苹果',
      doc: emptyDoc({ width: 16, height: 16 }),
      mode: 'llm',
      chat: async () => {
        rounds += 1
        return {
          role: 'assistant',
          tool_calls: [
            {
              id: `d${rounds}`,
              type: 'function',
              function: { name: 'doc_get', arguments: '{}' },
            },
          ],
        }
      },
      onEvent: (e) => events.push({ kind: e.kind, text: e.text }),
    })
    assert.equal(rounds, TOOL_ROUNDS)
    assert.ok(events.some((e) => e.kind === 'continue' && e.text === CONTINUE_TEXT))
    assert.equal(events.some((e) => e.text.includes('工具步数') || e.text.includes('工具循环')), false)
  })

  it('shows model prose even when the same turn also calls tools', async () => {
    const events: string[] = []
    let round = 0
    await runAgent({
      text: '画个苹果',
      doc: emptyDoc({ width: 16, height: 16 }),
      mode: 'llm',
      chat: async () => {
        round += 1
        if (round === 1) {
          return {
            role: 'assistant',
            content: '先铺色',
            tool_calls: [
              {
                id: 'd1',
                type: 'function',
                function: { name: 'doc_get', arguments: '{}' },
              },
            ],
          }
        }
        return { role: 'assistant', content: '' }
      },
      onEvent: (e) => {
        if (e.kind === 'assistant') events.push(e.text)
      },
    })
    assert.equal(events[0], '先铺色')
    assert.equal(events.at(-1), '画稿已改。')
    assert.equal(events.includes('好。'), false)
  })

  it('lets a resume turn finish without tools', async () => {
    const events: string[] = []
    await runAgent({
      text: resumeUserText('画个苹果'),
      doc: emptyDoc({ width: 16, height: 16 }),
      mode: 'llm',
      resume: true,
      chat: async () => ({ role: 'assistant', content: '已经做完了' }),
      onEvent: (e) => {
        if (e.kind === 'assistant') events.push(e.text)
      },
    })
    assert.ok(events.includes('已经做完了'))
  })
})
