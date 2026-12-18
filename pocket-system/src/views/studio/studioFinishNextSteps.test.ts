import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import type { ChatMessage } from '../../types'
import { buildIdeaCardText } from '../../lib/studio/createImTurns.ts'
import { createImResult } from '../../lib/studio/createImMessages.ts'
import {
  decodeChatJsonl,
  encodeChatLines,
} from '../../lib/durableStore/persistChat.ts'
import { shouldShowFinishNextSteps } from './studioFinishNextSteps.ts'
import { runDirectionIdeaSupplement } from './view/useStudioIdeaScopeSend.ts'

const studioDir = dirname(fileURLToPath(import.meta.url))

function msg(partial: Partial<ChatMessage> & Pick<ChatMessage, 'id' | 'role' | 'content'>): ChatMessage {
  return {
    createdAt: 1,
    ...partial,
  }
}

describe('shouldShowFinishNextSteps', () => {
  it('shows only on last assistant message when idle', () => {
    const last = msg({
      id: 'a1',
      role: 'assistant',
      content: '好了',
      kind: 'chat',
      nextSteps: ['换配色'],
    })
    const messages = [msg({ id: 'u1', role: 'user', content: '做记账' }), last]
    assert.equal(
      shouldShowFinishNextSteps(messages, last, {
        busy: false,
        awaitingUser: false,
        hasLiveAsk: false,
      }),
      true,
    )
  })

  it('hides when busy, awaiting ask, or not last message', () => {
    const last = msg({
      id: 'a1',
      role: 'assistant',
      content: '好了',
      nextSteps: ['换配色'],
    })
    const messages = [last, msg({ id: 'u2', role: 'user', content: '谢谢' })]
    assert.equal(
      shouldShowFinishNextSteps(messages, last, {
        busy: false,
        awaitingUser: false,
      }),
      false,
    )
    assert.equal(
      shouldShowFinishNextSteps([last], last, {
        busy: true,
        awaitingUser: false,
      }),
      false,
    )
    assert.equal(
      shouldShowFinishNextSteps([last], last, {
        busy: false,
        awaitingUser: true,
      }),
      false,
    )
  })

  it('shows an idea card that only has a direction offer', () => {
    const last = msg({
      id: 'idea-1',
      role: 'assistant',
      content: '记账',
      kind: 'idea',
      directionOffer: '露营',
    })
    assert.equal(
      shouldShowFinishNextSteps([last], last, {
        busy: false,
        awaitingUser: false,
      }),
      true,
    )
  })
})

describe('finish next steps send wiring', () => {
  it('StudioFinishNextStepsRow forwards the suggestion text to onPick', () => {
    const src = readFileSync(join(studioDir, 'StudioFinishNextStepsRow.tsx'), 'utf8')
    assert.match(src, /onClick=\{\(\) => onPick\(offerChip, offer\)\}/)
    assert.match(src, /onClick=\{\(\) => onPick\(step\)\}/)
  })

  it('StudioSessionDock sends picked text as user message', () => {
    const dock = readFileSync(join(studioDir, 'view', 'StudioSessionDock.tsx'), 'utf8')
    assert.match(dock, /onSendUserText: \(text, directionOffer\) =>/)
    assert.match(dock, /sendCreateNextStep\(text, directionOffer\)/)
    assert.match(dock, /void send\(\{ text, skipCustomWrap: true \}\)/)
  })

  it('create page transcript renders the row and sends through sendCreateNextStep', () => {
    const tr = readFileSync(join(studioDir, 'StudioImTranscript.tsx'), 'utf8')
    assert.match(tr, /StudioFinishNextStepsRow/)
    assert.match(tr, /ask\.onSendUserText\?\.\(text, directionOffer\)/)
    const block = readFileSync(join(studioDir, 'view', 'StudioCreateSheetBlock.tsx'), 'utf8')
    assert.match(block, /onSendUserText=\{\(text, directionOffer\) => sendCreateNextStep\(text, directionOffer\)\}/)
    const send = readFileSync(join(studioDir, 'view', 'useStudioIdeaScopeSend.ts'), 'utf8')
    assert.match(send, /send\(\{ text: typed, skipUserMessage: true \}\)/)
  })

  it('keeps a direction offer on the idea card instead of a sent user line', () => {
    const send = readFileSync(join(studioDir, 'view', 'useStudioIdeaScopeSend.ts'), 'utf8')
    const fn = send.slice(send.indexOf('const sendCreateNextStep'))
    const direction = fn.slice(fn.indexOf('if (directionLabel)'), fn.indexOf('const painted'))
    assert.ok(direction.includes('if (directionLabel)'))
    assert.match(fn, /directionOffer\?: string/)
    assert.doesNotMatch(fn, /parseDirectionNextStep/)
    assert.doesNotMatch(direction, /paintStudioUserChat/)
    assert.match(direction, /runDirectionIdeaSupplement/)
    assert.match(direction, /isIdeaCardPlaceholder\(row\.content\)/)
    const pending = direction.slice(
      direction.indexOf('if (!idea)'),
      direction.indexOf('setSparkError(failLabel)'),
    )
    assert.match(pending, /if \(pending\) return/)
    assert.match(send, /appendTranscript\(createImHint\(text\)\)/)
    assert.match(send, /failVisible\(softErrorMessage\(err\)\)/)
    assert.match(send, /ideaPlaceholderTitle\(opts\.locale\)/)
    const tr = readFileSync(join(studioDir, 'StudioImTranscript.tsx'), 'utf8')
    const inside = tr.indexOf("m.kind === 'idea' && showNext")
    const open = tr.indexOf('<StudioMessageActionRow')
    const outside = tr.indexOf("m.kind !== 'idea' && showNext")
    assert.ok(inside > 0 && inside < open && open < outside)
    const row = readFileSync(join(studioDir, 'StudioMessageActionRow.tsx'), 'utf8')
    const idea = row.slice(row.indexOf("message.kind === 'idea'"), row.lastIndexOf('return null'))
    assert.match(idea, /studio-idea-open/)
    assert.doesNotMatch(idea, /btn-primary|variant === 'primary'/)
    const css = readFileSync(
      join(studioDir, '../../styles/studio/studio-ask-hud.css'),
      'utf8',
    )
    assert.match(css, /\.studio-im-expand-block > \.studio-finish-next-steps[\s\S]*?align-self:\s*flex-start/)
    assert.match(
      css,
      /\.studio-finish-next-step-btn\s*\{[^}]*background:\s*var\(--glass-chip-bg\)/,
    )
    assert.doesNotMatch(
      css.match(/\.studio-finish-next-step-btn\s*\{[^}]+\}/)?.[0] ?? '',
      /accent-soft/,
    )
    assert.match(
      css,
      /\.studio-idea-open\s*\{[^}]*border: 1px solid var\(--glass-accent-edge\)[^}]*background:\s*var\(--glass-accent-soft\)/,
    )
    assert.doesNotMatch(
      css.match(/\.studio-idea-open\s*\{[^}]+\}/)?.[0] ?? '',
      /color-accent\)/,
    )
  })

  it('runDirectionIdeaSupplement calls the model and updates the idea card', async () => {
    const original = buildIdeaCardText('记账', '记支出和分类')
    const idea = {
      ...createImResult('idea', original),
      directionOffer: '露营',
    }
    const replaced: { id: string; content: string }[] = []
    let modelCalls = 0
    const ok = await runDirectionIdeaSupplement({
      locale: 'zh-CN',
      appId: 'app-test',
      idea,
      messages: [idea],
      directionLabel: '露营',
      failLabel: '生成失败，请重试',
      abortIdea: () => {},
      replaceTranscript: async (id, patch) => {
        replaced.push({ id, content: patch.content })
      },
      appendTranscript: async () => {},
      complete: async () => {
        modelCalls += 1
        return JSON.stringify({ title: '露营记账', goal: '记支出并带上露营场景' })
      },
    })
    assert.equal(ok, true)
    assert.equal(modelCalls, 1)
    assert.equal(replaced.length, 2)
    assert.equal(replaced[0]?.content, '正在想…')
    assert.match(replaced[1]?.content ?? '', /露营/)
  })

  it('runDirectionIdeaSupplement appends a transcript hint when fusion fails', async () => {
    const original = buildIdeaCardText('记账', '记支出')
    const idea = createImResult('idea', original)
    const appended: ChatMessage[] = []
    const ok = await runDirectionIdeaSupplement({
      locale: 'zh-CN',
      appId: 'app-test-fail',
      idea,
      messages: [idea],
      directionLabel: '露营',
      failLabel: '生成失败，请重试',
      abortIdea: () => {},
      replaceTranscript: async () => {},
      appendTranscript: async (msg) => {
        appended.push(msg)
      },
      complete: async () => {
        throw new Error('Failed to fetch')
      },
    })
    assert.equal(ok, false)
    assert.equal(appended.length, 1)
    assert.equal(appended[0]?.kind, 'hint')
    // Soft network copy, not the generic brainstormFail fallback.
    assert.match(appended[0]?.content ?? '', /网络|Network/i)
    assert.notEqual(appended[0]?.content, '生成失败，请重试')
  })

  it('persists last assistant nextSteps and directionOffer across chat.jsonl reload', () => {
    const u1 = msg({ id: 'u1', role: 'user', content: '做记账' })
    const a1 = msg({
      id: 'a1',
      role: 'assistant',
      content: '已做好第一版',
      kind: 'chat',
      nextSteps: ['换个配色', '加月度统计'],
      directionOffer: '露营',
    })
    const raw = `${encodeChatLines([u1, a1]).join('\n')}\n`
    const { messages } = decodeChatJsonl(raw)
    const reloaded = messages[1]
    assert.ok(reloaded)
    assert.deepEqual(reloaded.nextSteps, ['换个配色', '加月度统计'])
    assert.equal(reloaded.directionOffer, '露营')
    assert.equal(
      shouldShowFinishNextSteps(messages, reloaded, {
        busy: false,
        awaitingUser: false,
        hasLiveAsk: false,
      }),
      true,
    )
  })
})
