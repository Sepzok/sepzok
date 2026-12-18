import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { PROMPT_ACTION_OPEN_IDEA } from '../studio/transcriptPrompts.ts'
import {
  buildIdeaFromRequestUserMessage,
  buildRequestIdeaMessage,
  pickHostDirectionNextStep,
  runRequestIdeaFromComposer,
} from './ideaFromRequest.ts'
import { directionChipLabel } from './ideaDirectionSuggestion.ts'
import { softErrorMessage } from '../diagnostics/userFacingError.ts'

const here = dirname(fileURLToPath(import.meta.url))

describe('ideaFromRequest', () => {
  it('user message builder has no direction menu fields', () => {
    const user = buildIdeaFromRequestUserMessage({
      locale: 'zh-CN',
      request: '想一个记账应用',
    })
    assert.doesNotMatch(user, /候选方向词/)
    assert.doesNotMatch(user, /固定方向词/)
    assert.doesNotMatch(user, /辅方向/)
    assert.match(user, /想一个记账应用/)
  })

  it('idea card carries the open-idea action and one direction step', () => {
    const msg = buildRequestIdeaMessage({
      locale: 'zh-CN',
      title: '地铁清单',
      goal: '记下一站',
      openIdeaLabel: '打开创意',
      directionOffer: '通勤',
      nextSteps: ['换配色'],
    })
    assert.equal(msg.kind, 'idea')
    assert.equal(msg.actions?.[0]?.id, PROMPT_ACTION_OPEN_IDEA)
    assert.equal(msg.actions?.[0]?.label, '打开创意')
    assert.equal(msg.directionOffer, '通勤')
    assert.deepEqual(msg.nextSteps, ['换配色'])
    const blank = buildRequestIdeaMessage({
      locale: 'zh-CN',
      title: '地铁清单',
      goal: '记下一站',
      openIdeaLabel: '打开创意',
      directionOffer: '  ',
    })
    assert.equal(blank.directionOffer, undefined)
  })

  it('host direction offer stores the theme word, not the chip sentence', () => {
    const picked = pickHostDirectionNextStep({
      locale: 'zh-CN',
      salt: 1,
      modelNextSteps: ['换配色', '再紧凑一点', '多余的一条'],
    })
    assert.ok(picked.offer)
    assert.deepEqual(picked.nextSteps, ['换配色', '再紧凑一点'])
    assert.equal(picked.nextSteps.includes(picked.offer!), false)
    assert.equal(directionChipLabel('zh-CN', picked.offer!), `把“${picked.offer}”主题融入创意`)
  })

  it('useStudioIdeaScopeSend typed brief uses request idea flow not openIdeaScope', () => {
    const view = readFileSync(
      join(here, '../../views/studio/view/useStudioIdeaScopeSend.ts'),
      'utf8',
    )
    assert.match(view, /runRequestIdeaFromComposer/)
    assert.match(view, /setCreatePage\('process'\)/)
    const sendComposer = view.slice(
      view.indexOf('const sendCreateComposer'),
      view.indexOf('const sendCreateNextStep'),
    )
    assert.doesNotMatch(sendComposer, /openIdeaScope\(\{ preserve: true \}\)/)
    assert.doesNotMatch(sendComposer, /runNextIdeaSpot\(\)/)
    const nextStep = view.slice(view.indexOf('const sendCreateNextStep'))
    const completeAt = nextStep.indexOf('defaultCompleteIdea({')
    assert.ok(completeAt >= 0)
    assert.match(
      nextStep.slice(completeAt, completeAt + 280),
      /appId: appRef\.current\.id/,
    )
  })

  it('idea handoff claims the app only after session actions are required', () => {
    const view = readFileSync(
      join(here, '../../views/studio/view/useStudioIdeaScopeSend.ts'),
      'utf8',
    )
    const effectStart = view.indexOf('if (ideaHandoff !== true) return')
    const effectEnd = view.indexOf('const sendCreateComposer')
    assert.ok(effectStart >= 0 && effectEnd > effectStart)
    const effect = view.slice(effectStart, effectEnd)
    const abortAt = effect.indexOf('requireSessionActions(pluginHost).abortIdea()')
    const claimAt = effect.indexOf('ideaHandoffClaimed.add(appId)')
    assert.ok(abortAt >= 0, 'handoff must touch session actions before kicking')
    assert.ok(claimAt > abortAt, 'a throw before claim must leave the id free')
  })

  it('session plugins attach in layout, before passive idea handoff', () => {
    const host = readFileSync(
      join(here, '../../views/studio/view/useStudioPluginHost.ts'),
      'utf8',
    )
    const attachStart = host.indexOf('installStudioPlugins()')
    const activateStart = host.indexOf('useEffect(() => {\n    if (!sessionActive) return')
    assert.ok(attachStart >= 0 && activateStart > attachStart)
    const attach = host.slice(attachStart - 120, activateStart)
    assert.match(attach, /useLayoutEffect\(\(\) => \{/)
    assert.doesNotMatch(attach, /useEffect\(\(\) => \{/)
  })

  it('composer idea failure surfaces soft network copy, not brainstormFail', async () => {
    const fails: string[] = []
    await runRequestIdeaFromComposer({
      locale: 'zh-CN',
      request: '想一个记账应用',
      openIdeaLabel: '打开创意',
      failLabel: '生成失败，请重试',
      appId: 'app-test',
      appendTranscript: async () => {},
      replaceTranscript: async () => {},
      dropPlaceholder: async () => {},
      onFail: (message) => fails.push(message),
      complete: async () => {
        throw new Error('Failed to fetch')
      },
    })
    assert.equal(fails.length, 1)
    assert.equal(fails[0], softErrorMessage(new Error('Failed to fetch')))
    assert.match(fails[0] ?? '', /网络|Network/i)
    assert.notEqual(fails[0], '生成失败，请重试')
  })

  it('inspire spot catch uses softErrorMessage for LLM failures', () => {
    const actions = readFileSync(
      join(here, '../../views/studio/view/useStudioIdeaWorkActions.tsx'),
      'utf8',
    )
    assert.match(actions, /softErrorMessage\(err\)/)
    assert.doesNotMatch(
      actions,
      /catch \(err\) \{[\s\S]{0,400}setSparkError\(tr\('studio\.createIm\.brainstormFail'\)\)/,
    )
    const send = readFileSync(
      join(here, '../../views/studio/view/useStudioIdeaScopeSend.ts'),
      'utf8',
    )
    assert.match(send, /appendTranscript\(createImHint\(message\)\)/)
    assert.match(send, /failVisible\(softErrorMessage\(err\)\)/)
  })
})
