import assert from 'node:assert/strict'
import { beforeEach, describe, it } from 'node:test'
import type { PocketApp } from '../../types.ts'
import { setLocaleForTests } from '../i18n/runtime.ts'
import {
  appToAssistantSummary,
  parseMutationPlan,
  resolveLibraryAppRef,
  summarizeMutations,
  validateMutationsAgainstApps,
} from './mutations.ts'
import {
  LIBRARY_ASSISTANT_SYSTEM_PROMPT,
  QUICK_CLASSIFY_USER_PROMPT,
  QUICK_ONESHOT_USER_PROMPT,
} from './prompt.ts'
import { LIBRARY_ASSISTANT_TOOLS, executeLibraryTool } from './tools.ts'

function makeApp(
  partial: Partial<PocketApp> & { id: string; name: string },
): PocketApp {
  const now = Date.now()
  return {
    description: '',
    files: { 'index.html': '<html></html>' },
    entry: 'index.html',
    messages: [],
    createdAt: now,
    updatedAt: now,
    role: 'app',
    ...partial,
  }
}

function refError(r: ReturnType<typeof resolveLibraryAppRef>): string | null {
  return 'error' in r ? r.error : null
}

describe('libraryAssistant mutations', () => {
  beforeEach(() => {
    setLocaleForTests('zh-CN')
  })

  it('parses set_category / archive / restore', () => {
    const plan = parseMutationPlan({
      rationale: '整理',
      mutations: [
        { op: 'set_category', id: 'a', category: ' 工作 ' },
        { op: 'archive', id: 'b' },
        { op: 'restore', id: 'c' },
      ],
    })
    assert.equal(plan.mutations.length, 3)
    assert.deepEqual(plan.mutations[0], {
      op: 'set_category',
      id: 'a',
      category: '工作',
    })
    assert.equal(plan.rationale, '整理')
  })

  it('parses set_meta and set_icon', () => {
    const plan = parseMutationPlan({
      mutations: [
        {
          op: 'set_meta',
          id: 'a',
          name: '新名',
          preferredOrientation: 'landscape',
          themeColor: '#0b1220',
          colorScheme: 'dark',
          acceptShare: { mimeTypes: ['text/plain'] },
          requestedCapabilities: null,
        },
        { op: 'set_icon', id: 'a', iconId: 'calendar', color: '#fff' },
        { op: 'set_icon', id: 'b', clear: true },
      ],
    })
    assert.equal(plan.mutations.length, 3)
    assert.equal(plan.mutations[0].op, 'set_meta')
    if (plan.mutations[0].op === 'set_meta') {
      assert.equal(plan.mutations[0].patch.name, '新名')
      assert.equal(plan.mutations[0].patch.preferredOrientation, 'landscape')
      assert.equal(plan.mutations[0].patch.themeColor, '#0b1220')
      assert.equal(plan.mutations[0].patch.requestedCapabilities, null)
      assert.deepEqual(plan.mutations[0].patch.acceptShare, {
        mimeTypes: ['text/plain'],
      })
    }
    assert.deepEqual(plan.mutations[1], {
      op: 'set_icon',
      id: 'a',
      iconId: 'calendar',
      color: '#fff',
    })
    assert.deepEqual(plan.mutations[2], {
      op: 'set_icon',
      id: 'b',
      clear: true,
    })
  })

  it('rejects invalid orientation / theme / bare share star', () => {
    assert.throws(
      () =>
        parseMutationPlan({
          mutations: [
            { op: 'set_meta', id: 'a', preferredOrientation: 'sideways' },
          ],
        }),
      /preferredOrientation/,
    )
    assert.throws(
      () =>
        parseMutationPlan({
          mutations: [{ op: 'set_meta', id: 'a', themeColor: 'red' }],
        }),
      /themeColor/,
    )
    assert.throws(
      () =>
        parseMutationPlan({
          mutations: [
            { op: 'set_meta', id: 'a', acceptShare: { mimeTypes: ['*/*'] } },
          ],
        }),
      /\*\/\*/,
    )
    assert.throws(
      () =>
        parseMutationPlan({
          mutations: [{ op: 'set_icon', id: 'a' }],
        }),
      /iconId/,
    )
  })

  it('rejects purge in plan', () => {
    assert.throws(
      () =>
        parseMutationPlan({
          mutations: [{ op: 'purge', id: 'a' }],
        }),
      /彻底删除/,
    )
  })

  it('validateMutationsAgainstApps filters bad ops; allows meta on archived', () => {
    const apps = [
      makeApp({ id: 'a', name: 'Active' }),
      makeApp({ id: 'b', name: 'Archived', archivedAt: 1 }),
      makeApp({ id: 'h', name: 'Home', role: 'home' }),
    ]
    const { ok, errors } = validateMutationsAgainstApps(
      [
        { op: 'archive', id: 'a' },
        { op: 'archive', id: 'b' },
        { op: 'set_category', id: 'b', category: 'x' },
        { op: 'restore', id: 'a' },
        { op: 'archive', id: 'h' },
        { op: 'archive', id: 'missing' },
        {
          op: 'set_meta',
          id: 'b',
          patch: { preferredOrientation: 'portrait' },
        },
        { op: 'set_icon', id: 'b', iconId: 'note' },
      ],
      apps,
    )
    assert.deepEqual(ok, [
      { op: 'archive', id: 'a' },
      {
        op: 'set_meta',
        id: 'b',
        patch: { preferredOrientation: 'portrait' },
      },
      { op: 'set_icon', id: 'b', iconId: 'note' },
    ])
    assert.ok(errors.length >= 4)
  })

  it('resolveLibraryAppRef matches id, unique name, unique packageKey', () => {
    const apps = [
      makeApp({
        id: 'app-uuid-1',
        name: '记花销',
        packageKey: 'sepzok.user.app-uuid-1',
      }),
      makeApp({ id: 'app-uuid-2', name: '清单', packageKey: 'list.pkg' }),
    ]
    const byId = resolveLibraryAppRef('app-uuid-1', apps)
    assert.ok(!('error' in byId))
    assert.equal(byId.app.id, 'app-uuid-1')
    const byName = resolveLibraryAppRef('记花销', apps)
    assert.ok(!('error' in byName))
    assert.equal(byName.app.id, 'app-uuid-1')
    const byPkg = resolveLibraryAppRef('list.pkg', apps)
    assert.ok(!('error' in byPkg))
    assert.equal(byPkg.app.id, 'app-uuid-2')
    assert.equal(refError(resolveLibraryAppRef('promo-s3-ledger', apps)), 'not_found')
    assert.equal(
      refError(
        resolveLibraryAppRef('记花销', [
          ...apps,
          makeApp({ id: 'dup', name: '记花销' }),
        ]),
      ),
      'ambiguous',
    )
  })

  it('resolveLibraryAppRef matches names inside one scope: active, or archived for restore', () => {
    const active = makeApp({ id: 'live', name: '记账' })
    const binned = makeApp({ id: 'binned', name: '记账', archivedAt: 5 })
    const apps = [active, binned]
    const live = resolveLibraryAppRef('记账', apps)
    assert.ok(!('error' in live))
    assert.equal(live.app.id, 'live')
    const old = resolveLibraryAppRef('记账', apps, 'archived')
    assert.ok(!('error' in old))
    assert.equal(old.app.id, 'binned')
    const byId = resolveLibraryAppRef('binned', apps)
    assert.ok(!('error' in byId))
    assert.equal(byId.app.id, 'binned')
    const { ok, errors } = validateMutationsAgainstApps(
      [
        { op: 'archive', id: '记账' },
        { op: 'restore', id: '记账' },
      ],
      apps,
    )
    assert.deepEqual(errors, [])
    assert.deepEqual(
      ok.map((m) => m.id),
      ['live', 'binned'],
    )
  })

  it('validateMutationsAgainstApps rewrites name/packageKey refs to app.id', () => {
    const apps = [
      makeApp({
        id: 'app-uuid-1',
        name: '记花销',
        packageKey: 'ledger.pkg',
      }),
    ]
    const byName = validateMutationsAgainstApps(
      [{ op: 'archive', id: '记花销' }],
      apps,
    )
    assert.deepEqual(byName.ok, [{ op: 'archive', id: 'app-uuid-1' }])
    assert.equal(byName.errors.length, 0)

    const byPkg = validateMutationsAgainstApps(
      [{ op: 'archive', id: 'ledger.pkg' }],
      apps,
    )
    assert.deepEqual(byPkg.ok, [{ op: 'archive', id: 'app-uuid-1' }])

    const ambiguous = validateMutationsAgainstApps(
      [{ op: 'archive', id: '记花销' }],
      [apps[0]!, makeApp({ id: 'other', name: '记花销' })],
    )
    assert.equal(ambiguous.ok.length, 0)
    assert.match(ambiguous.errors[0]!, /多个应用/)
  })

  it('name and packageKey refs ignore official trial rows with the same name', () => {
    const copy = makeApp({
      id: 'app-copy',
      name: '记花销',
      packageKey: 'ledger.pkg',
      origin: {
        type: 'official-copy',
        templateId: 'pocket-ledger',
        templateVersion: '1.0.0',
        copiedAt: 1,
      },
    })
    const trial = makeApp({
      id: 'trial__pocket-ledger',
      name: '记花销',
      packageKey: 'ledger.pkg',
      origin: {
        type: 'official-trial',
        templateId: 'pocket-ledger',
        templateVersion: '1.0.0',
        createdAt: 1,
        expiresAt: Date.now() + 1000,
        source: 'builtin',
      },
    })
    const byName = resolveLibraryAppRef('记花销', [trial, copy])
    assert.ok(!('error' in byName))
    assert.equal(byName.app.id, 'app-copy')
    const byPkg = resolveLibraryAppRef('ledger.pkg', [trial, copy])
    assert.ok(!('error' in byPkg))
    assert.equal(byPkg.app.id, 'app-copy')
    assert.equal(
      refError(resolveLibraryAppRef('trial__pocket-ledger', [trial, copy])),
      'not_found',
    )
  })

  it('summarizeMutations', () => {
    assert.equal(
      summarizeMutations([
        { op: 'set_category', id: 'a', category: 't' },
        { op: 'set_meta', id: 'a', patch: { name: 'N' } },
        { op: 'set_icon', id: 'a', iconId: 'calendar' },
        { op: 'archive', id: 'b' },
      ]),
      '分类 1 · 应用信息 1 · 图标 1 · 删除 1',
    )
  })

  it('appToAssistantSummary includes meta fields', () => {
    const s = appToAssistantSummary(
      makeApp({
        id: 'a1',
        name: 'Demo',
        preferredOrientation: 'landscape',
        themeColor: '#112233',
        colorScheme: 'dark',
        icon: { kind: 'catalog', id: 'calendar' },
        acceptShare: { mimeTypes: ['text/plain'] },
        requestedCapabilities: [
          { provider: 'mcp', capabilities: ['list_notes'] },
        ],
      }),
    )
    assert.equal(s.icon, 'calendar')
    assert.equal(s.preferredOrientation, 'landscape')
    assert.equal(s.themeColor, '#112233')
    assert.equal(s.colorScheme, 'dark')
    assert.deepEqual(s.acceptShare, { mimeTypes: ['text/plain'] })
    assert.equal(s.requestedCapabilities?.[0]?.provider, 'mcp')
  })

  it('tools expose list/propose/icons; no purge op in enum', async () => {
    const names = LIBRARY_ASSISTANT_TOOLS.map((t) => t.function.name).sort()
    assert.deepEqual(names, [
      'list_icons',
      'list_library_apps',
      'propose_mutations',
      'search_icons',
    ])
    const propose = LIBRARY_ASSISTANT_TOOLS.find(
      (t) => t.function.name === 'propose_mutations',
    )!
    const opEnum = (
      propose.function.parameters as {
        properties: {
          mutations: { items: { properties: { op: { enum: string[] } } } }
        }
      }
    ).properties.mutations.items.properties.op.enum
    assert.deepEqual(opEnum, [
      'set_category',
      'set_meta',
      'set_icon',
      'archive',
      'restore',
    ])

    const apps = [
      makeApp({
        id: 'a1',
        name: 'Demo',
        preferredOrientation: 'landscape',
      }),
    ]
    const list = await executeLibraryTool(
      'list_library_apps',
      JSON.stringify({}),
      apps,
    )
    assert.equal(list.kind, 'list')
    if (list.kind === 'list') {
      const payload = JSON.parse(list.content) as {
        apps: { preferredOrientation: string | null }[]
      }
      assert.equal(payload.apps[0].preferredOrientation, 'landscape')
    }

    const unknown = await executeLibraryTool('search_icon', '{}', apps)
    assert.deepEqual(unknown, {
      kind: 'error',
      content: '未知工具：search_icon。最接近的工具是 search_icons，请改用它。',
    })

    const icons = await executeLibraryTool('list_icons', '{}', apps)
    assert.equal(icons.kind, 'list')
    if (icons.kind === 'list') {
      assert.match(icons.content, /calendar/)
    }

    const result = await executeLibraryTool(
      'propose_mutations',
      JSON.stringify({
        mutations: [
          { op: 'set_category', id: 'a1', category: '工具' },
          {
            op: 'set_meta',
            id: 'a1',
            preferredOrientation: 'portrait',
          },
        ],
      }),
      apps,
    )
    assert.equal(result.kind, 'propose')
    if (result.kind === 'propose') {
      assert.equal(result.plan.mutations.length, 2)
    }

    const byName = await executeLibraryTool(
      'propose_mutations',
      JSON.stringify({
        mutations: [{ op: 'archive', id: 'Demo' }],
      }),
      apps,
    )
    assert.equal(byName.kind, 'propose')
    if (byName.kind === 'propose') {
      assert.deepEqual(byName.plan.mutations, [{ op: 'archive', id: 'a1' }])
    }

    const missing = await executeLibraryTool(
      'propose_mutations',
      JSON.stringify({
        mutations: [{ op: 'archive', id: 'promo-s3-ledger' }],
      }),
      apps,
    )
    assert.equal(missing.kind, 'error')
    if (missing.kind === 'error') {
      assert.match(missing.content, /未找到应用/)
    }

    const empty = await executeLibraryTool(
      'propose_mutations',
      JSON.stringify({
        rationale: '这次没有足够把握',
        mutations: [],
      }),
      apps,
    )
    // Soft guidance for the model — must not surface as user-visible error.
    assert.equal(empty.kind, 'list')
    if (empty.kind === 'list') {
      const payload = JSON.parse(empty.content) as {
        ok: boolean
        code: string
        hint: string
      }
      assert.equal(payload.ok, false)
      assert.equal(payload.code, 'empty_mutations')
      assert.match(payload.hint, /不要调用 propose_mutations/)
      assert.match(payload.hint, /这次/)
    }

    const mutationsSchema = (
      propose.function.parameters as {
        properties: { mutations: { minItems?: number } }
      }
    ).properties.mutations
    assert.equal(mutationsSchema.minItems, 1)
  })

  it('prompts forbid empty propose_mutations and empty-deixis 这次', () => {
    assert.match(LIBRARY_ASSISTANT_SYSTEM_PROMPT, /不要调用 propose_mutations/)
    assert.match(LIBRARY_ASSISTANT_SYSTEM_PROMPT, /禁止空指的「这次」/)
    assert.match(LIBRARY_ASSISTANT_SYSTEM_PROMPT, /这次没有足够把握/)
    assert.match(QUICK_CLASSIFY_USER_PROMPT, /不要调用/)
    assert.match(QUICK_ONESHOT_USER_PROMPT, /不要调用/)
    assert.match(QUICK_ONESHOT_USER_PROMPT, /禁止空指的「这次」/)
    assert.doesNotMatch(QUICK_CLASSIFY_USER_PROMPT, /^- 调用 propose_mutations$/m)
    assert.doesNotMatch(
      QUICK_ONESHOT_USER_PROMPT,
      /调用 propose_mutations$/,
    )
  })
})
