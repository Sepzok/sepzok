import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import { resolveIdeaRefreshPrimary } from '../../lib/studio/createImIdeaCards.ts'
import { createImResult } from '../../lib/studio/createImMessages.ts'
import {
  listAdoptableIdeaCards,
  resolveUseIdeaMessage,
} from '../../lib/studio/createImIdeaCards.ts'
import { PROMPT_ACTION_OPEN_IDEA } from '../../lib/studio/transcriptPrompts.ts'
import { runOpenIdeaFromTranscriptAction } from './view/useStudioHomeHint.ts'

const here = dirname(fileURLToPath(import.meta.url))
const homeHintSrc = readFileSync(join(here, 'view/useStudioHomeHint.ts'), 'utf8')
const workActionsSrc = readFileSync(
  join(here, 'view/useStudioIdeaWorkActions.tsx'),
  'utf8',
)
const dispatchSrc = readFileSync(
  join(here, 'view/useStudioCreateImDispatch.ts'),
  'utf8',
)
const sendBarSrc = readFileSync(
  join(here, 'view/useStudioIdeaScopeSendBar.tsx'),
  'utf8',
)

describe('打开创意 from transcript', () => {
  it('opens idea scope with selection and spot text, not only create page', async () => {
    const idea = createImResult('idea', '喝水提醒\n每两小时提醒喝水')
    const openCalls: Array<{
      preserve?: boolean
      selectedMsgId?: string | null
    }> = []
    const painted: string[] = []
    let persisted: { id: string; action: string } | undefined

    await runOpenIdeaFromTranscriptAction(idea, PROMPT_ACTION_OPEN_IDEA, {
      openIdeaScope: (opts) => {
        openCalls.push(opts ?? {})
      },
      paintIdeaSpot: (text) => {
        painted.push(text)
      },
      persistMessageAction: async (id, action) => {
        persisted = { id, action }
      },
    })

    assert.equal(openCalls.length, 1)
    assert.equal(openCalls[0]?.preserve, true)
    assert.equal(openCalls[0]?.selectedMsgId, idea.id)
    assert.deepEqual(painted, [idea.content])
    assert.deepEqual(persisted, {
      id: idea.id,
      action: PROMPT_ACTION_OPEN_IDEA,
    })
  })

  it('start_create can resolve the opened card via selection (not empty adopt)', () => {
    const idea = createImResult('idea', '记账本\n记下每天花销')
    const adoptable = listAdoptableIdeaCards([idea])
    assert.equal(adoptable.length, 1)
    const resolved = resolveUseIdeaMessage([idea], idea.id)
    assert.equal(resolved?.id, idea.id)
    assert.match(dispatchSrc, /effectiveActionId === 'start_create'/)
    assert.match(dispatchSrc, /resolveUseIdeaMessage\(/)
    assert.match(dispatchSrc, /confirmPlan\(\{ ideaContent: idea\.content \}\)/)
  })

  it('wiring: handlePromptAction delegates to runOpenIdeaFromTranscriptAction', () => {
    assert.doesNotMatch(
      homeHintSrc,
      /PROMPT_ACTION_OPEN_IDEA[\s\S]{0,120}setCreatePage\('idea'\)/,
    )
    assert.match(homeHintSrc, /runOpenIdeaFromTranscriptAction\(/)
    assert.match(homeHintSrc, /openIdeaScope/)
    assert.match(homeHintSrc, /paintIdeaSpot/)
  })

  it('openIdeaScope keeps selectedMsgId instead of always clearing', () => {
    assert.match(workActionsSrc, /selectedMsgId\?: string \| null/)
    assert.match(
      workActionsSrc,
      /setSelectedCreateMsgId\(selectedMsgId\)[\s\S]*selectedCreateMsgIdRef\.current = selectedMsgId/,
    )
    assert.doesNotMatch(
      workActionsSrc,
      /openIdeaScope[\s\S]{0,900}setSelectedCreateMsgId\(null\)/,
    )
  })

  it('refresh uses chosen direction only; unpinned refresh samples a fresh direction', () => {
    assert.equal(
      resolveIdeaRefreshPrimary({
        scopePrimary: null,
        spotText: '记账\n记下每天花销',
        notes: '晚上',
      }),
      null,
    )
    assert.deepEqual(
      resolveIdeaRefreshPrimary({
        scopePrimary: '露营',
        spotText: '记账\n记下每天花销',
        notes: '晚上',
      }),
      { primary: '露营', notes: '晚上' },
    )
    assert.equal(
      resolveIdeaRefreshPrimary({
        scopePrimary: null,
        spotText: '正在想…',
        notes: '',
      }),
      null,
    )
    assert.match(workActionsSrc, /resolveIdeaRefreshPrimary/)
    assert.match(workActionsSrc, /sampleDirectionParts/)
    assert.match(workActionsSrc, /changeIdeaDirection/)
    assert.doesNotMatch(workActionsSrc, /if \(!primary\) \{\s*return\s*\}/)
  })

  it('idea workbench active still keys off ideaScopeOpen after open', () => {
    assert.match(sendBarSrc, /active: createPage === 'idea' && ideaScopeOpen/)
  })
})