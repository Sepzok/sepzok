import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import type { PocketApp } from '../../types.ts'
import {
  createPlanActionFlagPatch,
  draftPatchFromCreatePlan,
  formatIdeaAppActionHints,
  ideaAppActionKey,
  listIdeaAppActions,
  listVisiblePlanActionScope,
  matchIdeaAppAction,
  parseCreatePlanInvokeActions,
  type IdeaAppAction,
} from './ideaAppActions.ts'

const notesWrite: IdeaAppAction = {
  key: ideaAppActionKey('pkg:notes', 'write'),
  connectionId: 'pkg:notes',
  name: 'write',
  appId: 'notes-1',
  appName: '随手记',
  label: '记一笔',
  kind: 'quickAction',
}

function app(
  partial: Partial<PocketApp> & Pick<PocketApp, 'id' | 'name'>,
): PocketApp {
  return {
    description: '',
    files: {},
    entry: 'index.html',
    messages: [],
    createdAt: 1,
    updatedAt: 1,
    ...partial,
  }
}

describe('ideaAppActions', () => {
  it('matches typed chip labels locally and leaves prose for the model', () => {
    assert.equal(matchIdeaAppAction('记一笔', [notesWrite])?.key, notesWrite.key)
    assert.equal(
      matchIdeaAppAction('随手记 记一笔', [notesWrite])?.key,
      notesWrite.key,
    )
    assert.equal(
      matchIdeaAppAction('让别的应用能调用记一笔', [notesWrite]),
      null,
    )
  })

  it('lists the short label on chips and still matches the long description', () => {
    const listed = listIdeaAppActions([
      app({
        id: 'notes-1',
        name: '语音速记清单',
        packageKey: 'notes',
        quickActions: [
          {
            id: 'append',
            label: '追加',
            description: '把一句话追加进速记清单',
          },
        ],
      }),
    ])
    assert.equal(listed.length, 1)
    assert.equal(listed[0]?.label, '追加')
    assert.equal(listed[0]?.detail, '把一句话追加进速记清单')
    assert.notEqual(listed[0]?.label, listed[0]?.detail)
    assert.equal(matchIdeaAppAction('追加', listed)?.label, '追加')
    assert.equal(
      matchIdeaAppAction('把一句话追加进速记清单', listed)?.label,
      '追加',
    )
  })

  it('copies model plan flags onto the same chips as tapping', () => {
    const patch = draftPatchFromCreatePlan(
      {
        provideActions: true,
        invokeActions: parseCreatePlanInvokeActions([
          { connectionId: 'pkg:notes', name: 'write', label: '记一笔' },
        ]),
      },
      { capabilityIds: ['ocr'], invokeActionKeys: [] },
    )
    assert.ok(patch)
    assert.ok(patch.capabilityIds?.includes('provide_actions'))
    assert.ok(patch.capabilityIds?.includes('ocr'))
    assert.deepEqual(patch.invokeActionKeys, [notesWrite.key])
  })

  it('does not invent a usable plan from chips in the host hint', () => {
    const hint = formatIdeaAppActionHints({
      locale: 'zh-CN',
      provideActions: true,
      invokeKeys: [notesWrite.key],
      catalog: [notesWrite],
    })
    assert.match(hint, /可供调用/)
    assert.match(hint, /update_create_plan/)
    assert.match(hint, /provideActions:true/)
    assert.match(hint, /随手记/)
    assert.match(hint, /capability\.invoke/)
    assert.doesNotMatch(hint, /做出可玩的第一版/)
  })

  it('shows checked invoke chips on the plan without seeding checklist items', () => {
    const excerpt: IdeaAppAction = {
      ...notesWrite,
      key: ideaAppActionKey('pkg:moments', 'excerpt'),
      connectionId: 'pkg:moments',
      name: 'excerpt',
      appId: 'moments-1',
      appName: '片刻留痕',
      label: '一句话摘录',
    }
    const scope = listVisiblePlanActionScope({
      plan: { provideActions: false, invokeActions: [] },
      capabilityIds: ['ocr'],
      invokeActionKeys: [excerpt.key],
      catalog: [excerpt],
    })
    assert.equal(scope.provide, false)
    assert.deepEqual(
      scope.invoke.map((row) => row.label),
      ['片刻留痕 / 一句话摘录'],
    )
    const replace = createPlanActionFlagPatch({
      plan: { provideActions: true, invokeActions: [] },
      capabilityIds: ['ocr'],
      invokeActionKeys: [excerpt.key],
      catalog: [excerpt],
      mode: 'replace',
    })
    assert.ok(replace)
    assert.equal(replace.provideActions, false)
    assert.deepEqual(replace.invokeActions, [
      {
        connectionId: 'pkg:moments',
        name: 'excerpt',
        label: '一句话摘录',
      },
    ])
    assert.equal('items' in replace, false)
    const fillEmpty = createPlanActionFlagPatch({
      plan: {},
      invokeActionKeys: [excerpt.key],
      catalog: [excerpt],
      mode: 'fill',
    })
    assert.ok(fillEmpty)
    assert.equal(fillEmpty.provideActions, false)
    assert.equal(fillEmpty.invokeActions[0]?.label, '一句话摘录')
    const fill = createPlanActionFlagPatch({
      plan: {
        provideActions: false,
        invokeActions: [
          { connectionId: 'pkg:notes', name: 'write', label: '记一笔' },
        ],
      },
      capabilityIds: ['provide_actions'],
      invokeActionKeys: [excerpt.key],
      catalog: [excerpt],
      mode: 'fill',
    })
    assert.equal(fill, null)
  })
})
