import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import type { PocketApp } from '../types'
import { createEmptyApp } from './db.ts'
import {
  clearCreatePendingOnCommit,
  canOpenStudioWithoutHydrate,
  ensureAppCommitted,
  isCreatePendingApp,
  isStillEphemeralPending,
  isStudioCreateInProgress,
  pickStudioOpenApp,
  resolveStudioBackLabelKind,
  resolveStudioBackTarget,
  resolveStudioStoreMiss,
  planPendingCreateLeave,
  shouldKeepCreateDiscussion,
  shouldPersistEphemeralCreate,
  stampCreateDiscussionPersist,
  studioBackLabelI18nKey,
  shouldAdvanceCreateGuideModify,
  shouldDiscardPendingCreate,
} from './lazyCreate.ts'
import { createImHint, createImOpUser } from './studio/createImTurns.ts'

function emptyApp(partial?: Partial<PocketApp>): PocketApp {
  return {
    id: 'app_pending',
    name: '新应用',
    description: '',
    files: { 'index.html': '<!doctype html>' },
    entry: 'index.html',
    messages: [],
    createdAt: 1,
    updatedAt: 1,
    role: 'app',
    ...partial,
  }
}

describe('resolveStudioBackTarget', () => {
  it('peels back for pending create (not run)', () => {
    assert.equal(
      resolveStudioBackTarget({ isPendingCreate: true, isHomeApp: false }),
      'back',
    )
  })

  it('sends home apps home', () => {
    assert.equal(
      resolveStudioBackTarget({ isPendingCreate: false, isHomeApp: true }),
      'home',
    )
  })

  it('peels back for committed create conversations (not run)', () => {
    assert.equal(
      resolveStudioBackTarget({ isPendingCreate: false, isHomeApp: false }),
      'back',
    )
  })
})

describe('resolveStudioBackLabelKind', () => {
  it('keeps 返回 for create conversations after commit', () => {
    assert.equal(
      resolveStudioBackLabelKind({
        isPendingCreate: true,
        isHomeApp: false,
        openedFromRun: false,
      }),
      'back',
    )
    assert.equal(
      resolveStudioBackLabelKind({
        isPendingCreate: false,
        isHomeApp: false,
        openedFromRun: true,
      }),
      'back',
    )
    assert.equal(
      resolveStudioBackLabelKind({
        isPendingCreate: false,
        isHomeApp: false,
        openedFromRun: false,
      }),
      'back',
    )
  })

  it('keeps 首页 for home skins', () => {
    assert.equal(
      resolveStudioBackLabelKind({
        isPendingCreate: false,
        isHomeApp: true,
        openedFromRun: false,
      }),
      'home',
    )
  })
})

describe('studioBackLabelI18nKey', () => {
  it('maps label kinds to i18n keys', () => {
    assert.equal(studioBackLabelI18nKey('home'), 'studio.nav.home')
    assert.equal(studioBackLabelI18nKey('back'), 'studio.nav.back')
    assert.equal(studioBackLabelI18nKey('use'), 'studio.nav.use')
  })
})

describe('shouldDiscardPendingCreate', () => {
  it('discards when pending and not committing', () => {
    assert.equal(
      shouldDiscardPendingCreate({
        pendingId: 'app_1',
        committingId: null,
      }),
      true,
    )
  })

  it('keeps when commit already started', () => {
    assert.equal(
      shouldDiscardPendingCreate({
        pendingId: 'app_1',
        committingId: 'app_1',
      }),
      false,
    )
  })

  it('no-op when nothing pending', () => {
    assert.equal(
      shouldDiscardPendingCreate({ pendingId: null, committingId: 'x' }),
      false,
    )
  })

  it('keeps a discussed create even when still pending', () => {
    assert.equal(
      shouldDiscardPendingCreate({
        pendingId: 'app_1',
        committingId: null,
        keep: true,
      }),
      false,
    )
  })
})

describe('create discussion persist', () => {
  it('does not persist assistant-only seed', () => {
    assert.equal(shouldPersistEphemeralCreate([]), false)
    assert.equal(
      shouldPersistEphemeralCreate([createImHint('想做什么')]),
      false,
    )
  })

  it('persists after a user create-IM turn and stamps createPending', () => {
    assert.equal(
      shouldPersistEphemeralCreate([createImOpUser('category', '财经 · 收支')]),
      true,
    )
    const next = stampCreateDiscussionPersist(emptyApp(), {
      categoryId: 'finance',
      topicId: 'ledger',
      answers: { form: 'app' },
      customs: {},
    })
    assert.equal(next.createPending, true)
    assert.equal(next.createDraft?.categoryId, 'finance')
    assert.equal(isCreatePendingApp(next), true)
    assert.equal(
      isStudioCreateInProgress({
        pendingCreate: false,
        createPending: true,
      }),
      true,
    )
    const cleared = clearCreatePendingOnCommit(next)
    assert.equal(cleared.createPending, undefined)
    assert.equal(cleared.createDraft, undefined)
    assert.equal(isCreatePendingApp(cleared), false)
    assert.equal(
      shouldKeepCreateDiscussion({
        createPending: true,
        messages: [],
      }),
      true,
    )
    assert.equal(
      shouldKeepCreateDiscussion({
        messages: [createImOpUser('category', '财经 · 收支')],
      }),
      true,
    )
    assert.equal(shouldKeepCreateDiscussion({ messages: [] }), false)
    assert.deepEqual(
      planPendingCreateLeave({
        pending: true,
        committingId: null,
        app: {
          id: 'app_1',
          createPending: true,
          messages: [createImOpUser('category', '财经 · 收支')],
        },
      }),
      { discard: false, isPendingCreate: true },
    )
    assert.deepEqual(
      planPendingCreateLeave({
        pending: true,
        committingId: null,
        app: { id: 'app_1', messages: [] },
      }),
      { discard: true, isPendingCreate: true },
    )
    assert.deepEqual(
      planPendingCreateLeave({
        pending: false,
        committingId: null,
        app: {
          id: 'talk-1',
          createPending: true,
          messages: [createImOpUser('prefs', '选偏好')],
        },
      }),
      { discard: false, isPendingCreate: true },
    )
  })
})

describe('resolveStudioStoreMiss', () => {
  it('keeps a pending create that is not on disk yet', () => {
    assert.equal(
      resolveStudioStoreMiss({
        view: 'studio',
        activeId: 'draft-1',
        pendingCreateId: 'draft-1',
        memoryApp: null,
      }),
      'keep',
    )
  })

  it('keeps a studio session that still holds the unnamed draft', () => {
    assert.equal(
      resolveStudioStoreMiss({
        view: 'studio',
        activeId: 'draft-1',
        pendingCreateId: null,
        memoryApp: emptyApp({ id: 'draft-1' }),
      }),
      'keep',
    )
  })

  it('leaves run when the document is gone from disk and memory', () => {
    assert.equal(
      resolveStudioStoreMiss({
        view: 'run',
        activeId: 'gone',
        pendingCreateId: null,
        memoryApp: null,
      }),
      'leave',
    )
  })

  it('leaves studio when memory is a different app', () => {
    assert.equal(
      resolveStudioStoreMiss({
        view: 'studio',
        activeId: 'draft-1',
        pendingCreateId: null,
        memoryApp: emptyApp({ id: 'other' }),
      }),
      'leave',
    )
  })
})

describe('pickStudioOpenApp', () => {
  it('uses the memory draft when the list row has no files', () => {
    const listed = emptyApp({ id: 'draft-1', files: {} })
    const memory = emptyApp({ id: 'draft-1', files: { 'index.html': '<p>hi</p>' } })
    assert.equal(pickStudioOpenApp(listed, memory).files['index.html'], '<p>hi</p>')
  })

  it('keeps the list row when memory is missing or empty', () => {
    const listed = emptyApp({ id: 'draft-1', files: {} })
    assert.equal(pickStudioOpenApp(listed, null), listed)
    assert.equal(
      pickStudioOpenApp(listed, emptyApp({ id: 'draft-1', files: {} })),
      listed,
    )
  })
})

describe('canOpenStudioWithoutHydrate', () => {
  it('skips hydrate when starter files are already in memory', () => {
    assert.equal(
      canOpenStudioWithoutHydrate(
        emptyApp({ id: 'new-1', files: { 'index.html': '<main></main>' } }),
      ),
      true,
    )
  })

  it('marks list rows without file bodies as needing deferred hydrate', () => {
    assert.equal(
      canOpenStudioWithoutHydrate(emptyApp({ id: 'listed', files: {} })),
      false,
    )
  })
})

describe('isStillEphemeralPending', () => {
  it('stays ephemeral only until committed latch flips', () => {
    assert.equal(
      isStillEphemeralPending({ pendingProp: true, committed: false }),
      true,
    )
    assert.equal(
      isStillEphemeralPending({ pendingProp: true, committed: true }),
      false,
    )
    assert.equal(
      isStillEphemeralPending({ pendingProp: false, committed: false }),
      false,
    )
  })
})

describe('shouldAdvanceCreateGuideModify', () => {
  it('advances only on successful suggestModify send', () => {
    assert.equal(
      shouldAdvanceCreateGuideModify({
        phaseAtSend: 'suggestModify',
        runOk: true,
      }),
      true,
    )
    assert.equal(
      shouldAdvanceCreateGuideModify({
        phaseAtSend: 'suggestModify',
        runOk: false,
      }),
      false,
    )
    assert.equal(
      shouldAdvanceCreateGuideModify({
        phaseAtSend: 'awaitBuild',
        runOk: true,
      }),
      false,
    )
  })
})

describe('ensureAppCommitted', () => {
  it('does not putApp when not pending', async () => {
    let calls = 0
    const app = emptyApp()
    const result = await ensureAppCommitted(app, {
      pending: false,
      putApp: async () => {
        calls += 1
      },
    })
    assert.equal(calls, 0)
    assert.equal(result.didCommit, false)
  })

  it('putApp exactly once when pending, preserving user message', async () => {
    let calls = 0
    let started = false
    const withUser = emptyApp({
      messages: [
        {
          id: 'm1',
          role: 'user',
          content: '做个计时器',
          createdAt: Date.now(),
          kind: 'chat',
        },
      ],
    })
    const result = await ensureAppCommitted(withUser, {
      pending: true,
      onCommitStart: () => {
        started = true
      },
      putApp: async (a) => {
        assert.equal(started, true)
        calls += 1
        assert.equal(a.messages.length, 1)
        assert.equal(a.messages[0]?.content, '做个计时器')
      },
    })
    assert.equal(calls, 1)
    assert.equal(result.didCommit, true)
  })

  it('writes createPrompt from the first user sentence on an empty starter', async () => {
    const starter = createEmptyApp('新应用')
    starter.messages = [
      {
        id: 'm1',
        role: 'user',
        content: '做个番茄钟',
        createdAt: 1,
        kind: 'chat',
      },
    ]
    let stored: PocketApp | null = null
    await ensureAppCommitted(starter, {
      pending: true,
      putApp: async (a) => {
        stored = a
      },
    })
    assert.equal(stored?.createPrompt, '做个番茄钟')
    assert.equal(starter.createPrompt, '做个番茄钟')
  })

  it('keeps createPending on first persist so the app stays off the home grid', async () => {
    const starter = createEmptyApp('新应用')
    starter.createPending = true
    starter.createDraft = {
      categoryId: 'finance',
      topicId: null,
      answers: {},
      customs: {},
    }
    starter.messages = [
      {
        id: 'm1',
        role: 'user',
        content: '做个番茄钟',
        createdAt: 1,
        kind: 'chat',
      },
    ]
    let stored: PocketApp | null = null
    await ensureAppCommitted(starter, {
      pending: true,
      putApp: async (a) => {
        stored = a
      },
    })
    assert.equal(stored?.createPending, true)
    assert.equal(stored?.createDraft?.categoryId, 'finance')
    assert.equal(starter.createPending, true)
  })

  it('after commit, later calls with pending=true still put when caller clears latch via committed', async () => {
    let calls = 0
    const app = emptyApp()
    await ensureAppCommitted(app, {
      pending: true,
      putApp: async () => {
        calls += 1
      },
    })
    // Simulate Studio committedRef: second persist is not ephemeral.
    const second = await ensureAppCommitted(app, {
      pending: isStillEphemeralPending({
        pendingProp: true,
        committed: true,
      }),
      putApp: async () => {
        calls += 1
      },
    })
    assert.equal(calls, 1)
    assert.equal(second.didCommit, false)
    // Explicit non-pending put path used by normal persist after latch:
    await ensureAppCommitted(app, {
      pending: false,
      putApp: async () => {
        calls += 1
      },
    })
    // When not pending, ensureAppCommitted does not put — persist() calls putApp directly.
    assert.equal(calls, 1)
  })
})
