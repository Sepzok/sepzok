import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { afterEach, describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import { getLocale, setLocaleForTests, t } from '../i18n/runtime.ts'
import { hostAssistantSystemPrompt } from './prompt.ts'

const here = dirname(fileURLToPath(import.meta.url))

function read(rel: string) {
  return readFileSync(join(here, rel), 'utf8')
}

const startLocale = getLocale()
afterEach(() => setLocaleForTests(startLocale))

describe('hostAssistant wiring (source contract)', () => {
  it('official reply path uses runHostAssistant', () => {
    const reply = read('../voiceChat/reply.ts')
    assert.match(reply, /runHostAssistant/)
    assert.match(reply, /hostAssistant\/run\.ts/)
    assert.doesNotMatch(
      reply,
      /route === 'official'[\s\S]{0,400}chatCompletions\s*\(/,
    )
  })

  it('on-device reply path does not call runHostAssistant', () => {
    const reply = read('../voiceChat/reply.ts')
    const officialStart = reply.indexOf("if (route === 'official')")
    const ondeviceStart = reply.indexOf(
      "buildVoiceChatMessages(\n      turns,\n      'ondevice'",
    )
    assert.ok(officialStart >= 0 && ondeviceStart > officialStart)
    const officialSlice = reply.slice(officialStart, ondeviceStart)
    assert.match(officialSlice, /runHostAssistant/)
    assert.doesNotMatch(reply.slice(ondeviceStart), /runHostAssistant/)
  })

  it('HostSwipePage registers host assistant actions on chat view or home chat sheet', () => {
    const host = read('../../app/HostSwipePage.tsx')
    assert.match(host, /registerHostAssistantActions/)
    assert.match(host, /clearHostAssistantActions/)
    assert.match(host, /subscribeHostChatSheet/)
    assert.match(host, /readHostChatSheet/)
    assert.match(host, /hostChatSheetOpen/)
    assert.match(
      host,
      /view !== 'chat' && !hostChatSheetOpen|!hostChatSheetOpen[\s\S]{0,40}view !== 'chat'/,
    )
    assert.match(host, /kind === 'manageApps'[\s\S]*enterHomeManage\(\)/)
    assert.match(host, /proposeAppMutations/)
    assert.match(host, /openHomeCustomizeConversation\(\{ plan \}\)/)
    assert.doesNotMatch(host, /onManageApps=\{\(\) => openLibrary/)
    // Must not keep the old gate that only registered on the chat page view.
    assert.doesNotMatch(
      host,
      /if \(!active \|\| view !== 'chat'\) return/,
    )
  })
})

describe('hostAssistant prompts vs on-device', () => {
  it('official host prompt allows tool execution', () => {
    const prompt = hostAssistantSystemPrompt()
    assert.match(prompt, /工具/)
    assert.match(prompt, /不要假装无法操作/)
    assert.match(prompt, /没有工具调用的文字没有打开页面/)
    assert.match(prompt, /没进入/)
    assert.match(prompt, /ask_user/)
    assert.match(prompt, /既可能是改上一个应用、也可能是新建一个应用/)
    assert.match(prompt, /不要用 suggest_next_steps 代替询问/)
  })

  it('official host prompt binds quota answers to display 点 fields', () => {
    const prompt = hostAssistantSystemPrompt()
    assert.match(prompt, /remainingDisplay/)
    assert.match(prompt, /lastSpendDisplay/)
    assert.match(prompt, /点/)
    assert.doesNotMatch(prompt, /remaining 原值/)
  })

  it('on-device compact rules stay text-only', () => {
    for (const locale of ['zh-CN', 'en'] as const) {
      setLocaleForTests(locale)
      const rules = t('voiceChat.compact.rules')
      assert.match(rules, /text-only|只能文字|cannot open apps|不能代为打开/i)
      assert.match(rules, /official chat|官方对话/i)
    }
  })

  it('suggestions flow from run loop to the stored reply and the clickable chips', () => {
    const run = read('run.ts')
    assert.match(run, /result\.nextSteps/)
    assert.doesNotMatch(run, /nextSteps\?\.length && !left/)
    const reply = read('../voiceChat/reply.ts')
    assert.match(reply, /nextSteps = result\.nextSteps/)
    assert.match(reply, /executedActions = result\.executedActions/)
    const talk = read('../voiceChat/talk.ts')
    assert.match(
      talk,
      /appendVoiceChatAssistant\(\s*reply\.text,\s*reply\.nextSteps,\s*hostActionsToRemember\(reply\.executedActions\),\s*reply\.ask,\s*\)/,
    )
    const page = read('../../views/library/HostRootVoiceChatPage.tsx')
    assert.match(page, /host-root-voice-chat-next-steps/)
    assert.match(page, /host-root-voice-chat-ask-options/)
    assert.match(page, /StudioAskOptions/)
    assert.match(page, /onClick=\{\(\) => send\(\{ text: step, images: \[\] \}\)\}/)
    assert.match(hostAssistantSystemPrompt(), /suggest_next_steps/)
  })
})
