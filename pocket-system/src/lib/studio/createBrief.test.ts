import { readStudioAgentRunSource, readStudioViewSource } from '../../../scripts/lib/read-studio-source.mjs'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import {
  CREATE_BRIEF_SYSTEM,
  briefInputFromDraft,
  buildLocalCreateBrief,
  emptyCreateDraft,
  estimateCreateMinutes,
  filterAnsweredFollowUps,
  hydrateCreateDraft,
  isCreateBriefLocallyComplete,
  listBriefFollowUps,
  resolveConfirmCreateBrief,
  resolveCreateBrief,
} from './createBrief.ts'
import { dispatchEmptyCreateSend } from './createLayout.ts'

describe('createBrief', () => {
  it('builds a local recap when form and prompt are enough', async () => {
    let called = 0
    const result = await resolveCreateBrief({
      input: {
        prompt: '做一个本地记账轻应用，能记收支和翻月。',
        locale: 'zh-CN',
        domain: 'tools',
        topicId: 'ledger',
        topicTitle: '收支',
        form: 'app',
      },
      complete: async () => {
        called += 1
        return '{"recap":"should not run","followUps":["density"],"minutes":9}'
      },
    })
    assert.equal(called, 0)
    assert.equal(result.usedOneshot, false)
    assert.match(result.recap, /记账|轻应用/)
    assert.deepEqual(result.followUps, [])
    assert.equal(result.minutesMin, 2)
    assert.equal(result.minutesMax, 4)
  })

  it('confirms a long remix prompt without slicing the catalog seed', () => {
    const local = buildLocalCreateBrief({
      prompt:
        '请做一个轻量本地应用：记收入支出，能翻月看流水，分类能自己改。',
      locale: 'zh-CN',
      form: 'app',
    })
    assert.match(local.recap, /按上面的目标做轻应用/)
    assert.doesNotMatch(local.recap, /请做一个轻量本地应用：记收入/)
    const en = buildLocalCreateBrief({
      prompt:
        'Make a ledger light app: log income and spend, flip months, edit categories.',
      locale: 'en',
      form: 'app',
    })
    assert.match(en.recap, /from the goal above/)
  })

  it('lets Start making proceed from a held prompt even before ready', () => {
    assert.equal(
      resolveConfirmCreateBrief({ ready: false, draftText: '记账' }),
      null,
    )
    assert.deepEqual(
      resolveConfirmCreateBrief({
        ready: false,
        heldText: '请做一个轻量本地应用：记收入支出',
      }),
      { text: '请做一个轻量本地应用：记收入支出' },
    )
    assert.equal(
      resolveConfirmCreateBrief({ ready: false, heldText: '  ', draftText: '' }),
      null,
    )
  })

  it('still asks to confirm with zero follow-ups', () => {
    const local = buildLocalCreateBrief({
      prompt: '做一个番茄钟，专注和休息两轮。',
      locale: 'zh-CN',
      form: 'app',
      topicId: 'focus',
      topicTitle: '计时专注',
    })
    assert.equal(local.followUps.length, 0)
    assert.ok(local.recap.trim())
    assert.equal(isCreateBriefLocallyComplete({
      prompt: '做一个番茄钟，专注和休息两轮。',
      form: 'app',
      topicId: 'focus',
    }), true)
  })

  it('asks for the form when it is missing', async () => {
    let called = 0
    const result = await resolveCreateBrief({
      input: {
        prompt: '记账',
        locale: 'zh-CN',
        form: '',
        topicId: null,
      },
      complete: async () => {
        called += 1
        return '{"recap":"做记账轻应用。","followUps":["form"],"minutes":3}'
      },
    })
    assert.equal(called, 1)
    assert.equal(result.usedOneshot, true)
    assert.ok(result.followUps.includes('form'))
    assert.doesNotMatch(CREATE_BRIEF_SYSTEM, /记账/)
    assert.doesNotMatch(CREATE_BRIEF_SYSTEM, /\blook\b/)
  })

  it('keeps already-selected follow-ups and only drops inapplicable density', async () => {
    const result = await resolveCreateBrief({
      input: {
        prompt: 'hi',
        locale: 'en',
        form: 'game',
        explicitPrefIds: ['form', 'surface'],
      },
      complete: async () =>
        '{"recap":"Make a game.","followUps":["surface","density"],"minutes":5}',
    })
    assert.equal(result.usedOneshot, true)
    assert.deepEqual(result.followUps, [])
    assert.doesNotMatch(CREATE_BRIEF_SYSTEM, /surface/)
    assert.deepEqual(
      filterAnsweredFollowUps(
        { prompt: 'hi', form: 'app', explicitPrefIds: ['surface'] },
        ['surface', 'density'],
      ),
      ['density'],
    )
    assert.deepEqual(
      filterAnsweredFollowUps(
        { prompt: 'hi', form: 'page' },
        ['density'],
      ),
      ['density'],
    )
  })

  it('keeps start-making confirm on the existing brief confirm path', () => {
    const here = dirname(fileURLToPath(import.meta.url))
    const run = readStudioAgentRunSource()
    const pickerPath = join(here, '../../components/CreateGuideExamplePicker.tsx')
    const view = readStudioViewSource()
    const sheet = readFileSync(
      join(here, '../../views/studio/StudioCreateSheet.tsx'),
      'utf8',
    )
    assert.match(run, /dispatchEmptyCreateSend\(/)
    assert.match(run, /planEmptyCreateGates\(/)
    assert.match(run, /skipBrief: gates\.skipBrief/)
    assert.match(run, /briefDone: createBriefDoneRef\.current/)
    assert.match(run, /void startCreateBrief\(/)
    const briefAt = run.indexOf('async function startCreateBrief')
    const briefEnd = run.indexOf('const confirmCreateBrief', briefAt)
    const brief = run.slice(briefAt, briefEnd)
    assert.match(brief, /paintStudioUserChat\(/)
    assert.match(brief, /h\.onAppChange\(/)
    assert.match(brief, /persistLiveApp\(/)
    assert.doesNotMatch(brief, /await h\.appendTranscript/)
    assert.doesNotMatch(brief, /void persist\(/)
    assert.match(run, /skipBrief: true/)
    assert.match(run, /skipCreatePrefsRef\.current = true/)
    assert.match(run, /getCreateDraft/)
    assert.match(run, /libraryCategoryFromCreateLabel/)
    assert.match(run, /withCreatePrefsBlock/)
    assert.match(run, /categoryLabel/)
    assert.match(run, /createBriefActive/)
    assert.match(view, /shouldShowCreateSheet\(\{[\s\S]*?createBriefActive/)
    assert.match(run, /createImResult\(\s*'brief'/)
    assert.match(run, /skipUserMessage: true/)
    assert.match(run, /shouldAppendUserChat/)
    assert.match(run, /createChoiceMessage\(/)
    assert.match(run, /source: 'brief'/)
    assert.match(run, /createBriefReadyRef\.current = true/)
    assert.match(run, /buildLocalCreateBrief\(/)
    assert.match(run, /resolveConfirmCreateBrief\(/)
    assert.match(run, /lastUserChatContent\(/)
    assert.match(run, /createBriefAppIdRef/)
    assert.doesNotMatch(
      run,
      /useEffect\(\(\) => \{\s*clearCreateBrief\(\)\s*\}, \[app\.id\]\)/,
    )
    assert.doesNotMatch(run, /chrome\.createGuide\.brief\.loading/)
    const readyAt = run.indexOf('createBriefReadyRef.current = true')
    const resolveAt = run.indexOf('await resolveCreateBrief')
    assert.ok(readyAt >= 0 && resolveAt > readyAt)
    assert.equal(existsSync(pickerPath), false)
    assert.doesNotMatch(run, /我们先分析/)
    assert.doesNotMatch(sheet, /studio-create-sheet-eta/)
    assert.doesNotMatch(sheet, /etaHint/)
    assert.doesNotMatch(sheet, /promptFilledHint/)
    assert.doesNotMatch(run, /beginPageStudio/)
    assert.doesNotMatch(run, /persistHarnessViaChain/)
  })

  it('typed empty-create send goes to the agent; follow-up chips can set a dimension', () => {
    let agentCalls = 0
    dispatchEmptyCreateSend({
      emptyCreate: true,
      skipBrief: false,
      briefDone: false,
      onBrief: () => {},
      onAgent: () => {
        agentCalls += 1
      },
    })
    assert.equal(agentCalls, 1)
    dispatchEmptyCreateSend({
      emptyCreate: true,
      skipBrief: false,
      briefDone: false,
      continueIntent: true,
      onBrief: () => {},
      onAgent: () => {
        agentCalls += 1
      },
    })
    assert.equal(agentCalls, 2)
    agentCalls = 0
    const missing = listBriefFollowUps({ prompt: '记', form: '' })
    assert.ok(missing.includes('form'))
    const afterChip = listBriefFollowUps({
      prompt: '记',
      form: 'app',
      explicitPrefIds: ['form'],
    })
    assert.equal(afterChip.includes('form'), false)
    dispatchEmptyCreateSend({
      emptyCreate: true,
      skipBrief: true,
      briefDone: true,
      onBrief: () => {},
      onAgent: () => {
        agentCalls += 1
      },
    })
    assert.equal(agentCalls, 1)
  })

  it('maps draft answers into the brief input', () => {
    const input = briefInputFromDraft(
      '做一个本地记账',
      {
        categoryId: 'tools',
        topicId: 'ledger',
        topicTitle: '收支',
        answers: { form: 'app' },
        customs: {},
      },
      'zh-CN',
    )
    assert.equal(input.form, 'app')
    assert.equal(input.topicTitle, '收支')
    assert.ok(input.explicitPrefIds?.includes('form'))
  })

  it('falls back to a local recap when oneshot throws', async () => {
    const result = await resolveCreateBrief({
      input: {
        prompt: '记账',
        locale: 'zh-CN',
        form: '',
        topicId: null,
      },
      complete: async () => {
        throw new Error('no_key')
      },
    })
    assert.equal(result.usedOneshot, false)
    assert.match(result.recap, /轻应用|记账/)
    assert.ok(result.followUps.includes('form'))
  })

  it('hydrates a stored create draft over empty defaults', () => {
    const empty = emptyCreateDraft()
    assert.equal(empty.categoryId, null)
    assert.equal(empty.answers.form, 'app')
    const next = hydrateCreateDraft({
      categoryId: 'finance',
      topicId: 'ledger',
      categoryLabel: '财经',
      answers: { form: 'app' },
      customs: {},
    })
    assert.equal(next.categoryId, 'finance')
    assert.equal(next.topicId, 'ledger')
    assert.equal(next.answers.surface, 'light')
    assert.deepEqual(next.categoryIds, ['finance'])
    assert.deepEqual(next.topicIds, ['ledger'])
    assert.deepEqual(next.capabilityIds, [])
    assert.equal(next.ideaNotes, '')
    assert.deepEqual(next.sparkPicks, [])
    assert.equal(next.sparkFormBias, 'either')
    assert.equal(next.sparkIdeaStyle, 'balanced')
    assert.equal(next.medicalSceneConfirmed, false)
    const arrays = hydrateCreateDraft({
      categoryId: 'finance',
      topicId: 'ledger',
      categoryIds: ['finance', 'life'],
      topicIds: [],
      capabilityIds: ['ocr', 'slm'],
      ideaNotes: '只要提醒',
      sparkFormBias: 'game',
      sparkIdeaStyle: 'open',
      medicalSceneConfirmed: true,
      answers: { form: 'app' },
      customs: {},
    })
    assert.deepEqual(arrays.categoryIds, ['finance', 'life'])
    assert.deepEqual(arrays.topicIds, [])
    assert.deepEqual(arrays.capabilityIds, ['ocr', 'slm'])
    assert.equal(arrays.ideaNotes, '只要提醒')
    assert.equal(arrays.sparkFormBias, 'game')
    assert.equal(arrays.sparkIdeaStyle, 'open')
    assert.equal(arrays.medicalSceneConfirmed, true)
    assert.equal(
      hydrateCreateDraft({
        categoryId: null,
        topicId: null,
        medicalSceneConfirmed: 'yes' as unknown as boolean,
        answers: {},
        customs: {},
      }).medicalSceneConfirmed,
      false,
    )
    assert.equal(
      hydrateCreateDraft({
        categoryId: null,
        topicId: null,
        sparkFormBias: 'nope' as 'either',
        sparkIdeaStyle: 'nope' as 'balanced',
        answers: {},
        customs: {},
      }).sparkFormBias,
      'either',
    )
    assert.equal(
      hydrateCreateDraft({
        categoryId: null,
        topicId: null,
        sparkIdeaStyle: 'nope' as 'balanced',
        answers: {},
        customs: {},
      }).sparkIdeaStyle,
      'balanced',
    )
    assert.deepEqual(
      hydrateCreateDraft({
        categoryId: null,
        topicId: null,
        capabilityIds: ['ocr', 'speechAsrFacade', 'ocr', ''],
        answers: {},
        customs: {},
      }).capabilityIds,
      ['ocr'],
    )
    assert.equal(hydrateCreateDraft(null).categoryId, null)
  })

  it('estimates app / game / heavy minutes', () => {
    assert.deepEqual(estimateCreateMinutes({ form: 'page' }), { min: 2, max: 4 })
    assert.deepEqual(estimateCreateMinutes({ form: 'app' }), { min: 2, max: 4 })
    assert.deepEqual(estimateCreateMinutes({ form: 'game' }), { min: 4, max: 8 })
    assert.deepEqual(estimateCreateMinutes({ form: 'app', heavy: true }), {
      min: 6,
      max: 12,
    })
  })
})
