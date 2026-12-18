import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  createImSurfaceShowsScopeChips,
  isCreateImCommandEnabled,
  resolveCreateImCommandSurface,
  resolveCreateImFootCommands,
  shouldConfirmPlanOnStartMaking,
  type CreateImCommandFacts,
  type CreateImCommandLabels,
} from './createImCommands.ts'
import { createImControlKind } from './createImIntent.ts'

const LABELS: CreateImCommandLabels = {
  startMaking: '开始制作',
  pushIdeas: '推出几个点子',
  pushIdeasAgain: '再推一批',
  lucky: '帮我想一个',
  luckyAgain: '再想一个',
  discard: '丢弃',
  keep: '收藏',
  execute: '执行',
  kit: '配套',
  keepList: '收藏列表',
  closeInspire: '关闭',
  useIdea: '开始制作',
  forkIdea: '另做一款',
  scopeTabs: '选题',
  extraNotes: '补充说明',
  cancelInput: '取消输入',
  iterateConfirm: '对照后继续',
  iterateScope: '选题',
}

function facts(partial: Partial<CreateImCommandFacts> = {}): CreateImCommandFacts {
  return {
    page: 'idea',
    inspireOpen: false,
    supplementOpen: false,
    iterateScope: false,
    barKind: 'empty',
    hasNotes: false,
    hasSparkParts: false,
    hasSelectedMix: false,
    hasIdeaCard: false,
    hasInspirePreview: false,
    selectedIdeaReady: false,
    createComposerOpen: false,
    iterateComposerVisible: false,
    luckyCanFire: false,
    sparkBusy: false,
    createImWorking: false,
    iterateSteerReady: false,
    ...partial,
  }
}

function ids(list: { id: string }[]): string[] {
  return list.map((row) => row.id)
}

describe('resolveCreateImCommandSurface', () => {
  it('uses brief until inspire or supplement opens on the idea page', () => {
    assert.equal(resolveCreateImCommandSurface(facts()), 'brief')
    assert.equal(
      resolveCreateImCommandSurface(facts({ inspireOpen: false })),
      'brief',
    )
    assert.equal(
      resolveCreateImCommandSurface(facts({ inspireOpen: true })),
      'inspire',
    )
    assert.equal(
      resolveCreateImCommandSurface(facts({ supplementOpen: true })),
      'supplement',
    )
  })

  it('lets iterate chrome win over quiet brief', () => {
    assert.equal(
      resolveCreateImCommandSurface(facts({ iterateScope: true })),
      'iterate_foot',
    )
    assert.equal(
      resolveCreateImCommandSurface(
        facts({ iterateScope: true, inspireOpen: true }),
      ),
      'iterate_panel',
    )
  })

  it('maps process idea cards and legacy choice bars', () => {
    assert.equal(
      resolveCreateImCommandSurface(
        facts({ page: 'process', barKind: 'idea' }),
      ),
      'idea_card',
    )
    assert.equal(
      resolveCreateImCommandSurface(
        facts({ page: 'process', barKind: 'category' }),
      ),
      'choice',
    )
  })
})

describe('resolveCreateImFootCommands', () => {
  it('quiet brief foot is empty until an idea card lands', () => {
    const list = resolveCreateImFootCommands(facts(), LABELS)
    assert.deepEqual(ids(list), [])
    assert.ok(!list.some((a) => a.id === 'push_ideas'))
    assert.ok(!list.some((a) => a.id === 'close_inspire'))
    assert.deepEqual(
      ids(resolveCreateImFootCommands(facts({ hasIdeaCard: true }), LABELS)),
      ['use_idea'],
    )
    assert.deepEqual(
      ids(resolveCreateImFootCommands(facts({ inspireOpen: true }), LABELS)),
      [],
    )
  })

  it('process idea_card is start-making / fork / lucky again', () => {
    const list = resolveCreateImFootCommands(
      facts({ page: 'process', barKind: 'idea' }),
      LABELS,
    )
    assert.deepEqual(ids(list), ['use_idea', 'fork_idea', 'lucky'])
    assert.equal(list.find((a) => a.id === 'use_idea')?.label, '开始制作')
    assert.equal(list.find((a) => a.id === 'use_idea')?.kind, 'command')
    assert.equal(list.find((a) => a.id === 'fork_idea')?.kind, 'form')
    assert.equal(list.find((a) => a.id === 'lucky')?.kind, 'form')
    // Choice bars still fill lucky. Only this dock quiets the reroll.
    assert.equal(createImControlKind('lucky'), 'command')
    assert.equal(createImControlKind('fork_idea'), 'form')
    const confirm = resolveCreateImFootCommands(
      facts({ iterateScope: true, inspireOpen: true }),
      LABELS,
    )
    assert.equal(confirm.find((a) => a.id === 'iterate_confirm')?.kind, 'command')
    assert.equal(confirm.find((a) => a.id === 'extra_notes')?.kind, 'form')
  })

  it('marks which surfaces carry scope chips', () => {
    assert.equal(createImSurfaceShowsScopeChips('inspire'), false)
    assert.equal(createImSurfaceShowsScopeChips('supplement'), true)
    assert.equal(createImSurfaceShowsScopeChips('iterate_panel'), true)
    assert.equal(createImSurfaceShowsScopeChips('brief'), false)
    assert.equal(createImSurfaceShowsScopeChips('idea_card'), false)
  })
})

describe('isCreateImCommandEnabled / shouldConfirmPlanOnStartMaking', () => {
  it('enables start_create / use_idea only when an adoptable idea is ready', () => {
    assert.equal(
      isCreateImCommandEnabled('start_create', facts({ hasNotes: true })),
      false,
    )
    assert.equal(
      isCreateImCommandEnabled('start_create', facts({ hasIdeaCard: true })),
      true,
    )
    assert.equal(
      isCreateImCommandEnabled(
        'use_idea',
        facts({ hasIdeaCard: true }),
      ),
      true,
    )
    assert.equal(
      isCreateImCommandEnabled(
        'use_idea',
        facts({ inspireOpen: true, hasInspirePreview: true }),
      ),
      true,
    )
    assert.equal(
      isCreateImCommandEnabled(
        'use_idea',
        facts({ inspireOpen: true, hasIdeaCard: true }),
      ),
      false,
    )
    assert.equal(
      isCreateImCommandEnabled(
        'use_idea',
        facts({ page: 'process', barKind: 'idea', hasIdeaCard: true }),
      ),
      true,
    )
  })

  it('lets idea-page discard fire without a category pick', () => {
    assert.equal(
      isCreateImCommandEnabled(
        'lucky',
        facts({
          luckyCanFire: false,
          hasInspireBoard: false,
          hasInspirePreview: false,
        }),
      ),
      true,
    )
    assert.equal(
      isCreateImCommandEnabled(
        'keep_idea',
        facts({ hasInspirePreview: true }),
      ),
      true,
    )
    assert.equal(
      isCreateImCommandEnabled('keep_idea', facts()),
      false,
    )
  })

  it('only confirms plan on start_making when a usable plan exists', () => {
    assert.equal(shouldConfirmPlanOnStartMaking(true), true)
    assert.equal(shouldConfirmPlanOnStartMaking(false), false)
  })

  it('iterate_foot toggles open_input vs cancel/scope when composer is open', () => {
    assert.deepEqual(
      ids(
        resolveCreateImFootCommands(
          facts({
            iterateScope: true,
            iterateComposerVisible: false,
          }),
          LABELS,
        ),
      ),
      [],
    )
    assert.deepEqual(
      ids(
        resolveCreateImFootCommands(
          facts({
            iterateScope: true,
            iterateComposerVisible: true,
            createComposerOpen: true,
            page: 'plan',
          }),
          LABELS,
        ),
      ),
      [],
    )
    assert.deepEqual(
      ids(
        resolveCreateImFootCommands(
          facts({
            iterateScope: true,
            iterateComposerVisible: true,
            createComposerOpen: true,
            page: 'process',
          }),
          LABELS,
        ),
      ),
      [],
    )
  })

  it('disables use_idea and iterate_confirm while createImWorking', () => {
    assert.equal(
      isCreateImCommandEnabled(
        'use_idea',
        facts({ hasIdeaCard: true, createImWorking: true }),
      ),
      false,
    )
    assert.equal(
      isCreateImCommandEnabled(
        'iterate_confirm',
        facts({ iterateSteerReady: true, createImWorking: true }),
      ),
      false,
    )
    assert.equal(
      isCreateImCommandEnabled(
        'iterate_confirm',
        facts({ iterateSteerReady: true, createImWorking: false }),
      ),
      true,
    )
  })
})
