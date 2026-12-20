import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { afterEach, beforeEach, describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import { IDEA_CAPABILITIES } from '../createGuide/ideaCapabilities.ts'
import { getLocale, setLocaleForTests } from '../i18n/runtime.ts'
import { AGENT_SYSTEM_PROMPT } from '../systemPrompt.ts'
import { AGENT_SYSTEM_PROMPT_EN } from './prompts/appAgent.en.ts'
import type { WorkspaceMeta } from './tools/types.ts'
import {
  ATTACHED_PLATFORM_EXAMPLES_MARKER,
  ATTACHED_PLATFORM_EXAMPLES_MARKER_EN,
  IDEA_CAPABILITY_EXAMPLE_IDS,
  KERNEL_PLATFORM_EXAMPLE_IDS,
  attachPlatformExamplePrompts,
  collectUserPlatformExampleIds,
  exampleIdsForIdeaCapabilities,
  exampleIdsForRequestedCapabilities,
  exampleIdsForSituation,
  historyHasAttachedPlatformExamples,
  ideaCapabilityExampleMapComplete,
} from './platform-examples/attach.ts'
import {
  clearRemoteConstraintPack,
  findExample,
  getBuiltinConstraintPack,
  resetActiveConstraintPackCache,
} from './constraints/index.ts'
import { readPlatformExample } from './platform-examples/catalog.ts'

function exampleBody(id: string): string {
  return findExample(getBuiltinConstraintPack(), id)?.body ?? readPlatformExample(id).body
}

const here = dirname(fileURLToPath(import.meta.url))
const localePrev = getLocale()
beforeEach(async () => {
  setLocaleForTests('zh-CN')
  await clearRemoteConstraintPack()
  resetActiveConstraintPackCache()
})
afterEach(() => setLocaleForTests(localePrev))

function meta(partial: Partial<WorkspaceMeta> = {}): WorkspaceMeta {
  return {
    name: 't',
    description: '',
    entry: 'index.html',
    ...partial,
  }
}

describe('platform example attach maps', () => {
  it('has an explicit row for every create-picker chip', () => {
    assert.equal(ideaCapabilityExampleMapComplete(), true)
    assert.equal(
      Object.keys(IDEA_CAPABILITY_EXAMPLE_IDS).length,
      IDEA_CAPABILITIES.length,
    )
    assert.equal(IDEA_CAPABILITY_EXAMPLE_IDS.mic_record, null)
    assert.equal(IDEA_CAPABILITIES.length, 22)
  })

  it('maps picker chips to one primary example each', () => {
    assert.deepEqual(
      exampleIdsForIdeaCapabilities(['speech_recognize', 'llm', 'mic_record']),
      ['speech-asr', 'ai-chat-stream'],
    )
    assert.deepEqual(exampleIdsForIdeaCapabilities(['bogus', 'ocr']), [
      'ocr-recognize',
    ])
  })

  it('splits sepzok-speech recognize and synthesis; accepts pocket-* aliases', () => {
    assert.deepEqual(
      exampleIdsForRequestedCapabilities([
        {
          connectionId: 'pocket-speech',
          capabilities: ['speech_recognize'],
        },
      ]),
      ['speech-asr'],
    )
    assert.deepEqual(
      exampleIdsForRequestedCapabilities([
        {
          connectionId: 'sepzok-speech',
          capabilities: ['speech_synthesis'],
        },
      ]),
      ['speech-tts-cache'],
    )
    assert.deepEqual(
      exampleIdsForRequestedCapabilities([
        { connectionId: 'sepzok-translate', capabilities: ['translate'] },
      ]),
      ['translate-oneshot'],
    )
    assert.deepEqual(
      exampleIdsForRequestedCapabilities([
        { connectionId: 'sepzok-video', capabilities: ['edit'] },
      ]),
      ['video-edit'],
    )
  })

  it('adds game layout examples from form / landscape', () => {
    assert.deepEqual(exampleIdsForSituation({ form: 'game' }), [
      'overlay-modal-center',
      'canvas-2d-game',
    ])
    assert.deepEqual(
      exampleIdsForSituation({ preferredOrientation: 'landscape' }),
      ['overlay-modal-center', 'preferred-orientation'],
    )
    assert.deepEqual(
      exampleIdsForSituation({
        form: 'game',
        projection: '3d',
      }),
      ['overlay-modal-center'],
    )
    assert.deepEqual(
      exampleIdsForSituation({
        form: 'game',
        preferredOrientation: 'portrait',
        orientation: 'portrait',
      }),
      ['overlay-modal-center', 'canvas-2d-game'],
    )
    assert.deepEqual(
      exampleIdsForSituation({ acceptKeyboard: true }),
      ['speech-ime', 'ime-pad-fit', 'ime-pad-chrome', 'ime-pad-keys'],
    )
  })

  it('does not reattach kernel ids on the user list', () => {
    const ids = collectUserPlatformExampleIds(
      meta({
        createIdeaHint: { capabilityIds: ['speech_recognize'] },
      }),
    )
    assert.ok(ids.includes('speech-asr'))
    assert.ok(!ids.includes('local-storage-prefix'))
    assert.ok(!ids.includes('mobile-safe-layout'))
  })

  it('does not infer game examples from remembered prefs when editing', () => {
    assert.deepEqual(collectUserPlatformExampleIds(meta()), [])
    assert.deepEqual(
      collectUserPlatformExampleIds(
        meta({ preferredOrientation: 'landscape' }),
      ),
      ['overlay-modal-center', 'preferred-orientation'],
    )
  })

  it('attaches light-app-action-invoke from draft invoke keys', () => {
    const ids = collectUserPlatformExampleIds(
      meta({
        createIdeaHint: { invokeActionKeys: ['pkg:moments::excerpt'] },
      }),
    )
    assert.ok(ids.includes('light-app-action-invoke'))
  })

  it('attaches light-app-action-invoke from createPlan invokeActions', () => {
    const ids = collectUserPlatformExampleIds(
      meta({
        createPlan: {
          invokeActions: [
            { connectionId: 'pkg:notes', name: 'write', label: '记一笔' },
          ],
        } as WorkspaceMeta['createPlan'],
      }),
    )
    assert.ok(ids.includes('light-app-action-invoke'))
  })
})

describe('attachPlatformExamplePrompts', () => {
  it('keeps AGENT_SYSTEM_PROMPT as the system prefix and appends kernel bodies', async () => {
    const storage = exampleBody('local-storage-prefix')
    const layout = exampleBody('mobile-safe-layout')
    const attached = await attachPlatformExamplePrompts({
      systemPrompt: AGENT_SYSTEM_PROMPT,
      userPrompt: '做记账',
      meta: meta(),
      locale: 'zh-CN',
    })
    assert.ok(attached.systemPrompt.startsWith(AGENT_SYSTEM_PROMPT))
    assert.match(attached.systemPrompt, /已附平台示例（内核）/)
    assert.ok(attached.systemPrompt.includes(storage))
    assert.ok(attached.systemPrompt.includes(layout))
    assert.equal(attached.userPrompt, '做记账')
    assert.doesNotMatch(AGENT_SYSTEM_PROMPT, /const PREFIX = 'my-app-'/)
  })

  it('appends selected capability bodies on the user turn, not the system prefix', async () => {
    const asr = exampleBody('speech-asr')
    const stream = exampleBody('ai-chat-stream')
    const unused = exampleBody('ocr-recognize')
    const attached = await attachPlatformExamplePrompts({
      systemPrompt: AGENT_SYSTEM_PROMPT,
      userPrompt: '做语音问答',
      meta: meta({
        createIdeaHint: { capabilityIds: ['speech_recognize', 'llm'] },
      }),
      locale: 'zh-CN',
    })
    assert.ok(attached.userPrompt.includes(ATTACHED_PLATFORM_EXAMPLES_MARKER))
    assert.ok(attached.userPrompt.includes(asr))
    assert.ok(attached.userPrompt.includes(stream))
    assert.ok(attached.userPrompt.includes('### speech-asr'))
    assert.ok(attached.userPrompt.includes('### ai-chat-stream'))
    assert.ok(!attached.userPrompt.includes(unused))
    const systemSuffix = attached.systemPrompt.slice(AGENT_SYSTEM_PROMPT.length)
    assert.ok(!systemSuffix.includes(asr))
    assert.doesNotMatch(systemSuffix, /### speech-asr/)
    assert.doesNotMatch(systemSuffix, /### ai-chat-stream/)
  })

  it('attaches translate-oneshot from requestedCapabilities', async () => {
    const body = exampleBody('translate-oneshot')
    const attached = await attachPlatformExamplePrompts({
      systemPrompt: AGENT_SYSTEM_PROMPT,
      userPrompt: '改翻译',
      meta: meta({
        requestedCapabilities: [
          { connectionId: 'sepzok-translate', capabilities: ['translate'] },
        ],
      }),
      locale: 'zh-CN',
    })
    assert.ok(attached.userPrompt.includes(body))
  })

  it('attaches 2D game examples when form=game', async () => {
    const attached = await attachPlatformExamplePrompts({
      systemPrompt: AGENT_SYSTEM_PROMPT,
      userPrompt: '做游戏',
      meta: meta({
        createIdeaHint: { form: 'game', projection: '2d' },
      }),
      locale: 'zh-CN',
    })
    assert.ok(attached.userPrompt.includes(exampleBody('overlay-modal-center')))
    assert.ok(attached.userPrompt.includes(exampleBody('canvas-2d-game')))
    assert.ok(!attached.userPrompt.includes(exampleBody('preferred-orientation')))
    assert.doesNotMatch(attached.userPrompt, /requestedCapabilities/)
  })

  it('uses English overlay bodies and marker', async () => {
    setLocaleForTests('en')
    const attached = await attachPlatformExamplePrompts({
      systemPrompt: AGENT_SYSTEM_PROMPT_EN,
      userPrompt: 'Make a note app',
      meta: meta({
        createIdeaHint: { capabilityIds: ['speech_recognize'] },
      }),
      locale: 'en',
    })
    assert.ok(attached.systemPrompt.startsWith(AGENT_SYSTEM_PROMPT_EN))
    assert.match(attached.systemPrompt, /Attached platform examples \(kernel\)/)
    assert.ok(attached.userPrompt.includes(ATTACHED_PLATFORM_EXAMPLES_MARKER_EN))
    assert.match(attached.userPrompt, /Hold to talk/)
    assert.doesNotMatch(attached.userPrompt, /按住说话 → 宿主采集/)
  })

  it('skips the user appendix when history already has the marker', async () => {
    const attached = await attachPlatformExamplePrompts({
      systemPrompt: AGENT_SYSTEM_PROMPT,
      userPrompt: '再改一版',
      meta: meta({
        createIdeaHint: { capabilityIds: ['llm'] },
      }),
      history: [
        {
          id: '1',
          role: 'user',
          content: `${ATTACHED_PLATFORM_EXAMPLES_MARKER}\n旧正文`,
          createdAt: 1,
        },
      ],
      locale: 'zh-CN',
    })
    assert.ok(
      attached.systemPrompt.includes(exampleBody('local-storage-prefix')),
    )
    assert.equal(attached.userPrompt, '再改一版')
    assert.equal(
      historyHasAttachedPlatformExamples([
        {
          id: '1',
          role: 'user',
          content: ATTACHED_PLATFORM_EXAMPLES_MARKER_EN,
          createdAt: 1,
        },
      ]),
      true,
    )
  })

  it('does not treat an id list as an attached body', async () => {
    const attached = await attachPlatformExamplePrompts({
      systemPrompt: AGENT_SYSTEM_PROMPT,
      userPrompt: '做听写',
      meta: meta({
        createIdeaHint: { capabilityIds: ['speech_recognize'] },
      }),
      locale: 'zh-CN',
    })
    assert.ok(attached.userPrompt.includes('sepzok.speech.listen'))
    assert.ok(
      attached.userPrompt.includes(
        'Source of truth for Agent tool read_platform_example id=speech-asr',
      ),
    )
  })
})

describe('attach wiring', () => {
  it('runAppAgent and studioHarness attach before the loops', () => {
    const app = readFileSync(join(here, 'runners/app.ts'), 'utf8')
    const harness = readFileSync(
      join(here, '../../../plugins/studio-harness/web/studioHarnessImpl.ts'),
      'utf8',
    )
    assert.match(app, /attachPlatformExamplePrompts/)
    assert.match(app, /systemPrompt: attached\.systemPrompt/)
    assert.match(app, /userPrompt: attached\.userPrompt/)
    assert.match(harness, /runNativeWithAttachedExamples/)
    assert.match(harness, /attachPlatformExamplePrompts/)
    assert.match(harness, /shouldAttachAppPlatformExamples/)
  })

  it('kernel ids stay two fixed examples', () => {
    assert.deepEqual([...KERNEL_PLATFORM_EXAMPLE_IDS], [
      'local-storage-prefix',
      'mobile-safe-layout',
    ])
  })
})

it('keeps kernel preferences separate from the record example in both languages', async () => {
  for (const locale of ['zh-CN', 'en'] as const) {
    setLocaleForTests(locale)
    const { systemPrompt, userPrompt } = await attachPlatformExamplePrompts({
      systemPrompt: locale === 'en' ? AGENT_SYSTEM_PROMPT_EN : AGENT_SYSTEM_PROMPT,
      userPrompt: '100 × 0.8',
      meta: meta(),
      locale,
    })
    assert.equal(userPrompt, '100 × 0.8')
    assert.match(systemPrompt, /records\.settings\.set/)
    assert.doesNotMatch(systemPrompt, /localStorage\.setItem\(themeKey, theme\)/)
    assert.doesNotMatch(systemPrompt, /KEYS\.notes|KEYS\.todos|getNotes\(\)|setNotes\(text\)/)
    assert.match(systemPrompt, /records\.list\(\)/)
    assert.doesNotMatch(systemPrompt, /limit:\s*0\b/)
  }
})
