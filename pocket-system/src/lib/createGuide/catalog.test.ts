import { readStudioViewSource } from '../../../scripts/lib/read-studio-source.mjs'
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { getOfficialTemplate } from '../officialTemplates/catalog.ts'
import {
  CREATE_GUIDE_CATEGORIES,
  CREATE_GUIDE_EXAMPLES,
  CREATE_GUIDE_MODIFY_PROMPT,
  HEAVY_APP_CONSTRAINT,
  LIGHT_APP_CONSTRAINT,
  categoriesForGuide,
  examplePrompt,
  examplesForCategory,
  getExampleById,
  guideConstraintTail,
  promptLooksMinorTargeted,
  createGuideExampleNeedsOnline,
  resolveCreateGuideTemplateId,
  shouldAttachGuideConstraint,
  stripGuideConstraintTail,
  withGuideConstraint,
  draftForEmptyCreateSend,
  examplesForLucky,
  luckyIdeaText,
  pickLuckyExample,
  wrapCustomGoal,
} from './catalog.ts'
import { canonicalDomainId, getTopicById } from './taxonomy.ts'

describe('createGuide catalog', () => {
  it('light tail does not treat host intelligence as a backend', () => {
    assert.match(LIGHT_APP_CONSTRAINT, /不要自建后端/)
    assert.match(LIGHT_APP_CONSTRAINT, /先列表请用户确认/)
    assert.doesNotMatch(LIGHT_APP_CONSTRAINT, /不要后端、/)
  })

  it('has expected categories and examples', () => {
    const ids = CREATE_GUIDE_CATEGORIES.map((c) => c.id)
    assert.ok(ids.includes('app:工具'))
    assert.ok(ids.includes('app:创意'))
    assert.ok(ids.includes('game:动作'))
    assert.ok(!ids.includes('custom'))
    assert.ok(!ids.includes('boardGames'))
    assert.ok(!ids.includes('healthNews'))
    assert.ok(!ids.includes('tools'))

    const exampleIds = CREATE_GUIDE_EXAMPLES.map((e) => e.id)
    for (const id of [
      'xiangqi-drill',
      'mahjong-score',
      'moba-minimap',
      'royale-circle',
      'fitness-log',
      'news-clip',
      'journal-sticker',
      'req-board',
      'tutor-quiz',
      'fraction-story',
    ]) {
      assert.ok(exampleIds.includes(id), `missing ${id}`)
    }
    assert.equal(getExampleById('news-clip')?.category, 'info')
    assert.equal(getExampleById('xiangqi-drill')?.category, 'games')
    assert.equal(getExampleById('fitness-log')?.category, 'health')
    assert.equal(getExampleById('req-board')?.category, 'office')
    assert.equal(getExampleById('req-board')?.topic, 'collab')
    assert.equal(getExampleById('sepzok-ledger')?.category, 'finance')
    assert.equal(getExampleById('sepzok-ledger')?.topic, 'ledger')
    assert.equal(getExampleById('tip-split')?.topic, 'convert')
    assert.equal(getExampleById('focus-timer')?.topic, 'focus')
  })

  it('pins every example to an existing topic in its category', () => {
    for (const ex of CREATE_GUIDE_EXAMPLES) {
      const topic = getTopicById(ex.topic, { allowHeavy: true })
      assert.ok(topic, `${ex.id} topic ${ex.topic}`)
      const topicCat = canonicalDomainId(topic!.category)
      const exampleCat = canonicalDomainId(ex.category)
      assert.ok(
        topicCat === exampleCat ||
          (exampleCat === 'games' && topicCat.startsWith('game:')),
        ex.id,
      )
    }
  })

  it('keeps create-guide example categories on the official template domain', () => {
    assert.equal(getOfficialTemplate('req-board')?.domain, 'office')
    assert.equal(getOfficialTemplate('sepzok-ledger')?.domain, 'finance')
    assert.equal(getOfficialTemplate('tip-split')?.domain, 'tools')
    assert.equal(getOfficialTemplate('focus-timer')?.domain, 'tools')
    for (const ex of CREATE_GUIDE_EXAMPLES) {
      const templateId = resolveCreateGuideTemplateId(ex.id)
      assert.equal(getOfficialTemplate(templateId)?.domain, ex.category, ex.id)
    }
  })

  it('composer prompts stay natural-language without guideTails', () => {
    for (const ex of CREATE_GUIDE_EXAMPLES) {
      assert.ok(ex.prompt.trim().length > 40, ex.id)
      assert.ok(ex.promptEn.trim().length > 40, `${ex.id} promptEn`)
      assert.equal(
        ex.prompt.includes(LIGHT_APP_CONSTRAINT),
        false,
        `light tail leaked into composer prompt: ${ex.id}`,
      )
      assert.equal(
        ex.promptEn.includes(LIGHT_APP_CONSTRAINT),
        false,
        `light tail leaked into English prompt: ${ex.id}`,
      )
      assert.equal(
        ex.prompt.includes(HEAVY_APP_CONSTRAINT),
        false,
        `heavy tail leaked into composer prompt: ${ex.id}`,
      )
      assert.equal(
        ex.promptEn.includes(HEAVY_APP_CONSTRAINT),
        false,
        `heavy tail leaked into English prompt: ${ex.id}`,
      )
      if (!ex.heavy) {
        assert.equal(
          ex.prompt.includes('read_platform_example'),
          false,
          `tool-id leaked into beginner composer prompt: ${ex.id}`,
        )
        assert.equal(
          ex.promptEn.includes('read_platform_example'),
          false,
          `tool-id leaked into beginner English prompt: ${ex.id}`,
        )
        assert.equal(
          /localStorage|try\/catch/.test(ex.prompt),
          false,
          `constraint jargon in beginner prompt: ${ex.id}`,
        )
        assert.equal(
          /localStorage|try\/catch/.test(ex.promptEn),
          false,
          `constraint jargon in beginner English prompt: ${ex.id}`,
        )
      }
      assert.equal(promptLooksMinorTargeted(ex.prompt), false, ex.id)
      assert.equal(promptLooksMinorTargeted(ex.promptEn), false, `${ex.id} en`)
    }
    assert.ok(CREATE_GUIDE_MODIFY_PROMPT.includes('深蓝'))
  })

  it('examplePrompt follows locale and never falls back to Chinese', () => {
    const timer = getExampleById('focus-timer')
    assert.ok(timer)
    assert.equal(examplePrompt(timer, 'zh-CN'), timer.prompt)
    assert.equal(examplePrompt(timer, 'en'), timer.promptEn)
    assert.match(timer.promptEn, /pomodoro|focus/i)
    assert.match(timer.promptEn, /start\/pause\/reset/i)
    assert.match(timer.promptEn, /pocket-focus-timer-\*/)
    assert.doesNotMatch(timer.promptEn, /做一个番茄钟/)
    const view = readStudioViewSource()
    assert.match(view, /examplePrompt\(ex/)
    assert.doesNotMatch(view, /createImResult\('idea', ex\.prompt\)/)
  })

  it('game examples mark simplified / local', () => {
    const moba = getExampleById('moba-minimap')
    const royale = getExampleById('royale-circle')
    assert.ok(moba)
    assert.ok(royale)
    assert.match(moba.prompt, /简化/)
    assert.match(royale.prompt, /简化|单机/)
    assert.match(moba.promptEn, /simplified/i)
    assert.match(royale.promptEn, /simplified|offline/i)
  })

  it('parent examples are parent-oriented, not minor social', () => {
    for (const ex of examplesForCategory('learn')) {
      if (!/家长/.test(ex.prompt)) continue
      assert.match(ex.prompt, /家长/)
      assert.match(ex.promptEn, /parent/i)
      assert.equal(promptLooksMinorTargeted(ex.prompt), false)
      assert.equal(promptLooksMinorTargeted(ex.promptEn), false)
    }
  })

  it('wrapCustomGoal is draft-only; withGuideConstraint attaches tails', () => {
    assert.throws(() => wrapCustomGoal('  ', { locale: 'zh-CN' }))
    const draft = wrapCustomGoal('做一个番茄钟', { locale: 'zh-CN' })
    assert.ok(draft.includes('番茄钟'))
    assert.equal(draft.includes(LIGHT_APP_CONSTRAINT), false)
    assert.equal(draft.includes(HEAVY_APP_CONSTRAINT), false)

    const light = withGuideConstraint(draft, { locale: 'zh-CN' })
    assert.ok(light.includes(LIGHT_APP_CONSTRAINT))
    assert.equal(guideConstraintTail({ locale: 'zh-CN' }), LIGHT_APP_CONSTRAINT)

    const heavyDraft = wrapCustomGoal('做一个 3D 场景', {
      locale: 'zh-CN',
      allowHeavy: true,
    })
    assert.equal(heavyDraft.includes(HEAVY_APP_CONSTRAINT), false)
    const heavy = withGuideConstraint(heavyDraft, { allowHeavy: true, locale: 'zh-CN' })
    assert.ok(heavy.includes(HEAVY_APP_CONSTRAINT))
    assert.equal(heavy.includes(LIGHT_APP_CONSTRAINT), false)
    assert.equal(guideConstraintTail({ allowHeavy: true, locale: 'zh-CN' }), HEAVY_APP_CONSTRAINT)

    const enDraft = wrapCustomGoal('Focus timer', { locale: 'en' })
    assert.match(enDraft, /^Make a light local app: Focus timer\.$/)
    assert.doesNotMatch(enDraft, /请做一个/)
    const enLight = withGuideConstraint(enDraft, { locale: 'en' })
    assert.match(enLight, /previewable skeleton/)
    assert.doesNotMatch(enLight, /先骨架/)
    assert.doesNotMatch(enLight, /不要自建后端/)
    assert.equal(guideConstraintTail({ locale: 'en' }).includes('先骨架'), false)
    assert.match(guideConstraintTail({ locale: 'en' }), /previewable skeleton/)

    const stripped = stripGuideConstraintTail(light)
    assert.equal(stripped.includes(LIGHT_APP_CONSTRAINT), false)
    assert.match(stripped, /番茄钟/)
    const prefsKept = stripGuideConstraintTail(
      `${light}\n\n【制作偏好】\n- 配色：浅色`,
    )
    assert.match(prefsKept, /制作偏好/)
    assert.match(prefsKept, /浅色/)
    assert.equal(prefsKept.includes(LIGHT_APP_CONSTRAINT), false)

    assert.equal(
      draftForEmptyCreateSend('  番茄钟  ', { locale: 'zh-CN' }),
      '番茄钟',
    )
    assert.equal(
      draftForEmptyCreateSend('番茄钟', {
        locale: 'zh-CN',
        customActive: true,
      }),
      wrapCustomGoal('番茄钟', { locale: 'zh-CN' }),
    )
    assert.equal(
      draftForEmptyCreateSend('Focus timer', {
        locale: 'en',
        customActive: true,
      }),
      wrapCustomGoal('Focus timer', { locale: 'en' }),
    )
  })

  it('shouldAttachGuideConstraint follows first send, not coach phase', () => {
    assert.equal(
      shouldAttachGuideConstraint({
        createGuidePhase: 'awaitSend',
        hasUserMessages: true,
      }),
      false,
    )
    assert.equal(
      shouldAttachGuideConstraint({
        createGuidePhase: 'suggestModify',
        hasUserMessages: true,
      }),
      false,
    )
    assert.equal(
      shouldAttachGuideConstraint({
        createGuidePhase: null,
        hasUserMessages: false,
      }),
      true,
    )
    assert.equal(
      shouldAttachGuideConstraint({
        createGuidePhase: null,
        hasUserMessages: true,
      }),
      false,
    )
  })

  it('shows 2D creative examples without allowHeavy', () => {
    const catsOff = categoriesForGuide()
    assert.ok(catsOff.some((c) => c.id === 'app:创意'))
    const creative = examplesForCategory('creative')
    assert.ok(creative.some((e) => e.id === 'actor2d-player'))
    assert.ok(creative.some((e) => e.id === 'actor2d-studio'))
    for (const ex of creative) {
      assert.notEqual(ex.heavy, true, `2D example should not be heavy-gated: ${ex.id}`)
    }
  })

  it('hides heavy 3D chips unless allowHeavy', () => {
    const catsOff = categoriesForGuide()
    assert.ok(catsOff.some((c) => c.id === 'app:创意'))
    assert.equal(examplesForCategory('creative').some((e) => e.heavy), false)
    const heavyEx = examplesForCategory('creative', { allowHeavy: true })
    assert.ok(heavyEx.some((e) => e.id === 'webgl-lite'))
    assert.ok(heavyEx.some((e) => e.id === 'webgl-full'))
    assert.ok(heavyEx.some((e) => e.id === 'webgl-game'))
    assert.ok(heavyEx.some((e) => e.id === 'webgl-royale'))
    assert.ok(heavyEx.some((e) => e.id === 'webgl-moba'))
    assert.ok(heavyEx.some((e) => e.id === 'webgl-wilds'))
    assert.ok(heavyEx.some((e) => e.id === 'webgl-asset-showcase'))
    assert.ok(heavyEx.some((e) => e.id === 'webgl-avatar-studio'))
    assert.ok(heavyEx.some((e) => e.id === 'webgl-model-studio'))
    for (const ex of heavyEx.filter((e) => e.heavy)) {
      assert.equal(ex.prompt.includes(HEAVY_APP_CONSTRAINT), false, ex.id)
      assert.ok(
        withGuideConstraint(ex.prompt, { allowHeavy: true, locale: 'zh-CN' }).includes(
          HEAVY_APP_CONSTRAINT,
        ),
        ex.id,
      )
    }
    for (const cat of catsOff) {
      for (const ex of examplesForCategory(cat.id)) {
        assert.notEqual(ex.heavy, true, `light path leaked heavy: ${ex.id}`)
      }
    }
  })

  it('every CREATE_GUIDE_EXAMPLES id resolves to an official template', () => {
    for (const ex of CREATE_GUIDE_EXAMPLES) {
      const templateId = resolveCreateGuideTemplateId(ex.id)
      assert.ok(templateId, `unmapped example ${ex.id}`)
      assert.ok(
        getOfficialTemplate(templateId),
        `missing template ${templateId} for ${ex.id}`,
      )
    }
    const heavyEx = examplesForCategory('creative', { allowHeavy: true })
    assert.equal(heavyEx.length >= 3, true)
    for (const ex of heavyEx) {
      assert.ok(resolveCreateGuideTemplateId(ex.id), ex.id)
    }
    assert.equal(createGuideExampleNeedsOnline('xiangqi-drill'), false)
    assert.equal(createGuideExampleNeedsOnline('sepzok-ledger'), false)
  })

  it('lucky pool follows category and skips last pick', () => {
    const all = examplesForLucky('all')
    const board = examplesForLucky('games')
    assert.ok(all.length > board.length)
    assert.ok(board.every((e) => e.category === 'games'))
    assert.deepEqual(examplesForLucky(null), all)
    assert.equal(
      examplesForLucky('creative').some((e) => e.heavy),
      false,
    )
    assert.ok(examplesForLucky('creative', { allowHeavy: true }).length >= 3)

    const first = pickLuckyExample('games', { random: () => 0 })
    assert.ok(first)
    const second = pickLuckyExample('games', {
      excludeId: first!.id,
      random: () => 0,
    })
    assert.ok(second)
    assert.notEqual(second!.id, first!.id)
    assert.equal(second!.category, 'games')
    assert.match(luckyIdeaText(first!, 'zh-CN'), /：/)
    assert.match(luckyIdeaText(first!, 'en'), /: /)
  })

  it('lucky pool follows selected topic and does not fall back to the category', () => {
    const timer = examplesForLucky('tools', { topicId: 'focus' })
    assert.deepEqual(
      timer.map((e) => e.id),
      ['focus-timer'],
    )
    assert.equal(
      timer.some((e) => e.id === 'req-board' || e.id === 'sepzok-ledger' || e.id === 'tip-split'),
      false,
    )

    const tools = examplesForLucky('tools')
    const toolIds = tools.map((e) => e.id)
    assert.ok(toolIds.includes('focus-timer'))
    assert.ok(toolIds.includes('tip-split'))
    assert.equal(toolIds.includes('req-board'), false)
    assert.equal(toolIds.includes('sepzok-ledger'), false)

    assert.deepEqual(examplesForLucky('tools', { topicId: 'system' }), [])
    assert.deepEqual(
      examplesForLucky('office', { topicId: 'collab' }).map((e) => e.id),
      ['req-board'],
    )
    assert.deepEqual(
      examplesForLucky('finance', { topicId: 'ledger' }).map((e) => e.id),
      ['sepzok-ledger'],
    )
  })
})
