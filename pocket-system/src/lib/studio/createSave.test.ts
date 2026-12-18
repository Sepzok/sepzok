import { readStudioViewSource } from '../../../scripts/lib/read-studio-source.mjs'
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { createImHint, createImOpUser } from './createImTurns.ts'
import {
  createSaveStatusI18nKey,
  formatCreateSavedClock,
  isCreateDraftDirty,
  isCreateSaveNameDirty,
  isCreateSaveStatusActionable,
  resolveCreatePersistDocument,
  resolveCreateSaveCaption,
  resolveCreateSaveStatus,
  shouldWriteCreatePersist,
} from './createSave.ts'


const emptyDraft = {
  categoryId: null,
  topicId: null,
  answers: { form: 'app' },
  customs: {},
}

describe('shouldWriteCreatePersist', () => {
  it('writes when forced even with no user turns', () => {
    assert.equal(
      shouldWriteCreatePersist({ force: true, messages: [] }),
      true,
    )
    assert.equal(
      shouldWriteCreatePersist({
        force: true,
        messages: [createImHint('想做什么')],
      }),
      true,
    )
  })

  it('writes a stamped createPending even without new user turns', () => {
    assert.equal(
      shouldWriteCreatePersist({
        createPending: true,
        messages: [createImHint('想做什么')],
      }),
      true,
    )
  })

  it('does not write assistant-only seed without force or stamp', () => {
    assert.equal(shouldWriteCreatePersist({ messages: [] }), false)
    assert.equal(
      shouldWriteCreatePersist({
        messages: [createImHint('想做什么')],
      }),
      false,
    )
  })

  it('writes after a user create-IM turn', () => {
    assert.equal(
      shouldWriteCreatePersist({
        messages: [createImOpUser('category', '财经 · 收支')],
      }),
      true,
    )
  })
})

describe('resolveCreateSaveStatus', () => {
  it('prefers saving then failed then saved else unsaved', () => {
    assert.equal(
      resolveCreateSaveStatus({
        onDisk: true,
        dirty: false,
        saving: true,
        failed: true,
      }),
      'saving',
    )
    assert.equal(
      resolveCreateSaveStatus({
        onDisk: true,
        dirty: false,
        saving: false,
        failed: true,
      }),
      'failed',
    )
    assert.equal(
      resolveCreateSaveStatus({
        onDisk: true,
        dirty: false,
        saving: false,
        failed: false,
      }),
      'saved',
    )
    assert.equal(
      resolveCreateSaveStatus({
        onDisk: true,
        dirty: true,
        saving: false,
        failed: false,
      }),
      'unsaved',
    )
    assert.equal(
      resolveCreateSaveStatus({
        onDisk: false,
        dirty: false,
        saving: false,
        failed: false,
      }),
      'unsaved',
    )
  })

  it('maps each status to a createIm saveStatus key', () => {
    assert.equal(
      createSaveStatusI18nKey('unsaved'),
      'studio.createIm.saveStatus.unsaved',
    )
    assert.equal(
      createSaveStatusI18nKey('saving'),
      'studio.createIm.saveStatus.saving',
    )
    assert.equal(
      createSaveStatusI18nKey('saved'),
      'studio.createIm.saveStatus.saved',
    )
    assert.equal(
      createSaveStatusI18nKey('failed'),
      'studio.createIm.saveStatus.failed',
    )
  })

  it('only unsaved and failed captions stay tappable', () => {
    assert.equal(isCreateSaveStatusActionable('unsaved'), true)
    assert.equal(isCreateSaveStatusActionable('failed'), true)
    assert.equal(isCreateSaveStatusActionable('saved'), false)
    assert.equal(isCreateSaveStatusActionable('saving'), false)
  })
})

describe('create save caption', () => {
  const now = new Date(2026, 8, 12, 16, 0).getTime()
  const sameDay = new Date(2026, 8, 12, 14, 32).getTime()
  const otherDay = new Date(2026, 8, 11, 9, 5).getTime()
  const otherYear = new Date(2025, 11, 1, 9, 5).getTime()

  it('uses clock only on the same calendar day and date+clock otherwise', () => {
    assert.equal(formatCreateSavedClock(sameDay, now, 'zh-CN'), '14:32')
    assert.equal(formatCreateSavedClock(otherDay, now, 'zh-CN'), '9月11日 09:05')
    assert.equal(
      formatCreateSavedClock(otherYear, now, 'zh-CN'),
      '2025年12月1日 09:05',
    )
    assert.equal(formatCreateSavedClock(sameDay, now, 'en'), '14:32')
    assert.equal(formatCreateSavedClock(otherDay, now, 'en'), '11 Sep 09:05')
    assert.equal(
      formatCreateSavedClock(otherYear, now, 'en'),
      '1 Dec 2025 09:05',
    )
  })

  it('keeps saving / failed / unsaved as status keys, not a fake clock', () => {
    assert.deepEqual(
      resolveCreateSaveCaption({
        status: 'saving',
        savedAt: sameDay,
        now,
        locale: 'zh-CN',
      }),
      { kind: 'status', key: 'studio.createIm.saveStatus.saving' },
    )
    assert.deepEqual(
      resolveCreateSaveCaption({
        status: 'failed',
        savedAt: sameDay,
        now,
        locale: 'zh-CN',
      }),
      { kind: 'status', key: 'studio.createIm.saveStatus.failed' },
    )
    assert.deepEqual(
      resolveCreateSaveCaption({
        status: 'unsaved',
        savedAt: sameDay,
        now,
        locale: 'zh-CN',
      }),
      { kind: 'status', key: 'studio.createIm.saveStatus.unsaved' },
    )
    assert.deepEqual(
      resolveCreateSaveCaption({
        status: 'saved',
        savedAt: sameDay,
        now,
        locale: 'zh-CN',
      }),
      { kind: 'savedAt', time: '14:32' },
    )
    assert.deepEqual(
      resolveCreateSaveCaption({
        status: 'saved',
        savedAt: otherDay,
        now,
        locale: 'en',
      }),
      { kind: 'savedAt', time: '11 Sep 09:05' },
    )
  })
})

describe('isCreateDraftDirty', () => {
  it('is clean when nothing has been persisted yet', () => {
    assert.equal(isCreateDraftDirty(emptyDraft, null), false)
    assert.equal(isCreateDraftDirty(emptyDraft, undefined), false)
  })

  it('detects a category pick after the last persist', () => {
    assert.equal(isCreateDraftDirty(emptyDraft, emptyDraft), false)
    assert.equal(
      isCreateDraftDirty(
        { ...emptyDraft, categoryId: 'finance' },
        emptyDraft,
      ),
      true,
    )
    assert.equal(
      isCreateDraftDirty(
        { ...emptyDraft, capabilityIds: ['ocr'] },
        { ...emptyDraft, capabilityIds: [] },
      ),
      true,
    )
    assert.equal(
      isCreateDraftDirty(
        { ...emptyDraft, sparkIdeaStyle: 'open' },
        { ...emptyDraft, sparkIdeaStyle: 'balanced' },
      ),
      true,
    )
    assert.equal(
      isCreateDraftDirty(
        { ...emptyDraft, sparkIdeaStyle: 'balanced' },
        { ...emptyDraft, sparkIdeaStyle: 'balanced' },
      ),
      false,
    )
    assert.equal(
      isCreateDraftDirty(
        { ...emptyDraft, medicalSceneConfirmed: true },
        { ...emptyDraft, medicalSceneConfirmed: false },
      ),
      true,
    )
  })
})

describe('isCreateSaveNameDirty', () => {
  it('ignores empty or unchanged drafts', () => {
    assert.equal(isCreateSaveNameDirty('记账', ''), false)
    assert.equal(isCreateSaveNameDirty('记账', '  记账  '), false)
    assert.equal(isCreateSaveNameDirty('记账', '收支'), true)
  })
})

describe('resolveCreatePersistDocument', () => {
  const draft = {
    categoryId: 'finance' as const,
    topicId: null,
    answers: {},
    customs: {},
  }

  function app(partial: {
    createPending?: boolean
    createDraft?: typeof draft
  }) {
    return {
      id: 'a1',
      name: '未命名应用',
      description: '',
      files: {},
      entry: '',
      messages: [],
      createdAt: 1,
      updatedAt: 1,
      ...partial,
    }
  }

  const stamp = (
    next: ReturnType<typeof app>,
    nextDraft: typeof draft,
  ) => ({ ...next, createPending: true, createDraft: nextDraft })

  it('stamps an ephemeral create', () => {
    const next = resolveCreatePersistDocument({
      stamped: app({}),
      draft,
      ephemeral: true,
      stamp,
    })
    assert.equal(next.createPending, true)
    assert.equal(next.createDraft?.categoryId, 'finance')
  })

  it('keeps createDraft on a disk createPending without restamping from scratch', () => {
    const next = resolveCreatePersistDocument({
      stamped: app({ createPending: true }),
      draft,
      ephemeral: false,
      stamp,
    })
    assert.equal(next.createPending, true)
    assert.equal(next.createDraft?.categoryId, 'finance')
  })

  it('does not restamp createPending after the first Agent send', () => {
    const next = resolveCreatePersistDocument({
      stamped: app({}),
      draft,
      ephemeral: false,
      stamp,
    })
    assert.equal(next.createPending, undefined)
    assert.equal(next.createDraft, undefined)
  })

  it('does not restamp createPending after the app is revealed on the launcher', () => {
    const revealed = app({ createPending: undefined, createDraft: undefined })
    const next = resolveCreatePersistDocument({
      stamped: revealed,
      draft,
      ephemeral: false,
      stamp,
    })
    assert.equal(next.createPending, undefined)
    assert.equal(next.createDraft, undefined)
  })
})

describe('StudioView preserveDiskFiles persist', () => {
  it('keeps in-memory files for create preview while disk write stays meta-only', () => {
    const view = readStudioViewSource()
    const persistAt = view.indexOf(
      'async (next: PocketApp, opts?: { force?: boolean; preserveDiskFiles?: boolean })',
    )
    assert.ok(persistAt >= 0)
    // Bound by the real end of the function: the plan-stamping prologue grew it
    // past any fixed-width window.
    const persistEnd = view.indexOf('const persistLauncherReveal', persistAt)
    assert.ok(persistEnd > persistAt)
    const persistFn = view.slice(persistAt, persistEnd)
    assert.match(persistFn, /onAppChange\(toWrite\)/)
    assert.match(
      persistFn,
      /Boolean\(opts\?\.preserveDiskFiles\)\s*\|\|\s*isStudioAgentNativeAvailable\(\)/,
    )
    assert.match(
      persistFn,
      /putAppPreserveDiskFiles\(\{\s*\.\.\.toWrite,\s*files:\s*\{\}\s*\}\)/,
    )
    assert.match(persistFn, /codeBodiesToFlushOntoDisk/)
    assert.match(persistFn, /reloadAppFiles/)
    assert.match(persistFn, /return toWrite/)
    assert.doesNotMatch(persistFn, /onAppChange\(persisted\)/)
    assert.doesNotMatch(
      persistFn,
      /const persisted = opts\?\.preserveDiskFiles\s*\?\s*\{\s*\.\.\.toWrite,\s*files:\s*\{\}/,
    )
  })
})
