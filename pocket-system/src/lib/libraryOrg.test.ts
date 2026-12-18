import assert from 'node:assert/strict'
import { afterEach, beforeEach, describe, it } from 'node:test'
import type { PocketApp } from '../types.ts'
import { setLocaleForTests } from './i18n/runtime.ts'
import {
  APP_CATEGORIES_KEY,
  uncategorizedLabel,
  filterActiveApps,
  filterArchivedApps,
  filterLauncherApps,
  shouldHideFromLauncher,
  preferLauncherRevealInCatalog,
  withRecordedOpen,
  bumpAppOpenInCatalog,
  withRevealedOnLauncher,
  revealOnLauncherIfDelivered,
  groupAppsByCategory,
  isArchived,
  listCategoryNames,
  mergeAppMetaPatch,
  normalizeCategoryName,
  rememberCategory,
  removeCategoryFromDirectory,
} from './libraryOrg.ts'

const originalLocalStorage = globalThis.localStorage

function mockLocalStorage() {
  const store = new Map<string, string>()
  const api = {
    getItem(key: string) {
      return store.has(key) ? store.get(key)! : null
    },
    setItem(key: string, value: string) {
      store.set(key, String(value))
    },
    removeItem(key: string) {
      store.delete(key)
    },
    clear() {
      store.clear()
    },
    key() {
      return null
    },
    get length() {
      return store.size
    },
  }
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: api,
  })
}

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

beforeEach(() => {
  mockLocalStorage()
  setLocaleForTests('zh-CN')
})

afterEach(() => {
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: originalLocalStorage,
  })
})

describe('libraryOrg pure helpers', () => {
  it('isArchived', () => {
    assert.equal(isArchived({}), false)
    assert.equal(isArchived({ archivedAt: 0 }), false)
    assert.equal(isArchived({ archivedAt: 1 }), true)
  })

  it('normalizeCategoryName trims', () => {
    assert.equal(normalizeCategoryName('  工具  '), '工具')
    assert.equal(normalizeCategoryName('a   b'), 'a b')
  })

  it('withRecordedOpen bumps usage without updatedAt', () => {
    const app = makeApp({
      id: 'a1',
      name: 'X',
      updatedAt: 42,
      openCount: 2,
    })
    const next = withRecordedOpen(app, 99)
    assert.equal(next.updatedAt, 42)
    assert.equal(next.lastOpenedAt, 99)
    assert.equal(next.openCount, 3)
  })

  it('bumpAppOpenInCatalog bumps the matching light app and skips home skins', () => {
    const light = makeApp({ id: 'light', name: 'L', openCount: 0 })
    const home = makeApp({ id: 'home', name: 'H', role: 'home', openCount: 0 })
    const bumped = bumpAppOpenInCatalog([light, home], 'light', 50)
    assert.equal(bumped[0]!.openCount, 1)
    assert.equal(bumped[0]!.lastOpenedAt, 50)
    assert.equal(bumped[1]!.openCount, 0)
    const homeList = [home]
    const sameHome = bumpAppOpenInCatalog(homeList, 'home', 50)
    assert.equal(sameHome, homeList)
    assert.equal(sameHome[0]!.openCount, 0)
    const lightList = [light]
    const missing = bumpAppOpenInCatalog(lightList, 'nope', 50)
    assert.equal(missing, lightList)
  })

  it('mergeAppMetaPatch renames and sets orientation', () => {
    const app = makeApp({
      id: 'a1',
      name: 'Old',
      updatedAt: 1,
      preferredOrientation: 'any',
    })
    const next = mergeAppMetaPatch(app, {
      name: 'New',
      preferredOrientation: 'landscape',
    })
    assert.ok(next)
    assert.equal(next!.name, 'New')
    assert.equal(next!.preferredOrientation, 'landscape')
    assert.ok(next!.updatedAt >= 1)
    assert.equal(
      mergeAppMetaPatch(app, { name: 'Old', preferredOrientation: 'any' }),
      null,
    )
  })

  it('mergeAppMetaPatch clears orientation and theme', () => {
    const app = makeApp({
      id: 'a1',
      name: 'X',
      preferredOrientation: 'portrait',
      themeColor: '#112233',
      colorScheme: 'dark',
    })
    const next = mergeAppMetaPatch(app, {
      preferredOrientation: null,
      themeColor: null,
      colorScheme: null,
    })
    assert.ok(next)
    assert.equal(next!.preferredOrientation, undefined)
    assert.equal(next!.themeColor, undefined)
    assert.equal(next!.colorScheme, undefined)
  })

  it('filter active / archived excludes homes and trials', () => {
    const apps = [
      makeApp({ id: '1', name: 'A' }),
      makeApp({ id: '2', name: 'B', archivedAt: 10 }),
      makeApp({ id: 'h', name: 'Home', role: 'home' }),
      makeApp({
        id: 'trial__demo-remind',
        name: 'Trial',
        origin: {
          type: 'official-trial',
          templateId: 'demo-remind',
          templateVersion: '1.0.0',
          source: 'builtin',
          createdAt: 1,
          expiresAt: Date.now() + 1e9,
        },
      }),
    ]
    assert.deepEqual(
      filterActiveApps(apps).map((a) => a.id),
      ['1'],
    )
    assert.deepEqual(
      filterArchivedApps(apps).map((a) => a.id),
      ['2'],
    )
    assert.deepEqual(
      filterLauncherApps([
        makeApp({ id: '1', name: 'A' }),
        makeApp({ id: 'draft', name: '未命名应用', createPending: true }),
      ]).map((a) => a.id),
      ['1'],
    )
  })

  it('hides unfinished creates from the launcher until the user opens them', () => {
    assert.equal(
      shouldHideFromLauncher({
        name: 'Untitled app',
        createPending: true,
      }),
      true,
    )
    assert.equal(
      shouldHideFromLauncher({ name: '未命名应用' }),
      true,
    )
    assert.equal(
      shouldHideFromLauncher({ name: 'Untitled app' }),
      true,
    )
    assert.equal(
      shouldHideFromLauncher({ name: '记账本' }),
      false,
    )
    assert.equal(
      shouldHideFromLauncher({
        name: '未命名应用',
        lastOpenedAt: 10,
      }),
      false,
    )
    const used = withRecordedOpen(
      makeApp({ id: 'u', name: '未命名应用', createPending: true }),
      20,
    )
    assert.equal(used.createPending, undefined)
    assert.equal(used.lastOpenedAt, 20)
    assert.equal(shouldHideFromLauncher(used), false)
  })

  it('reveals a named createPending app on the launcher without bumping openCount', () => {
    const app = makeApp({
      id: 'done',
      name: '单位转换器',
      createPending: true,
      createDraft: {
        categoryId: 'tools',
        topicId: null,
        answers: {},
        customs: {},
      },
      openCount: 0,
      updatedAt: 42,
    })
    const next = withRevealedOnLauncher(app, 99)
    assert.equal(next.createPending, undefined)
    assert.equal(next.createDraft, undefined)
    assert.equal(next.openCount, 0)
    assert.equal(next.lastOpenedAt, undefined)
    assert.equal(next.updatedAt, 42)
    assert.equal(shouldHideFromLauncher(next), false)
    assert.deepEqual(
      filterLauncherApps([app, next]).map((row) => row.id),
      ['done'],
    )
  })

  it('reveals a placeholder-named create by stamping lastOpenedAt', () => {
    const app = makeApp({
      id: 'draft',
      name: '未命名应用',
      createPending: true,
    })
    const next = withRevealedOnLauncher(app, 77)
    assert.equal(next.createPending, undefined)
    assert.equal(next.lastOpenedAt, 77)
    assert.equal(next.openCount, undefined)
    assert.equal(shouldHideFromLauncher(next), false)
  })

  it('leaves the app hidden when pin or pack did not succeed', () => {
    const app = makeApp({
      id: 'pending',
      name: '单位转换器',
      createPending: true,
    })
    const failed = revealOnLauncherIfDelivered(app, false, 10)
    assert.equal(failed, app)
    assert.equal(shouldHideFromLauncher(failed), true)
    const ok = revealOnLauncherIfDelivered(app, true, 10)
    assert.equal(shouldHideFromLauncher(ok), false)
    assert.equal(ok.createPending, undefined)
  })

  it('returns the same app when it is already on the launcher', () => {
    const app = makeApp({ id: 'ready', name: '记账本' })
    assert.equal(withRevealedOnLauncher(app), app)
  })

  it('keeps an in-memory launcher reveal over a still-pending disk row', () => {
    const revealed = makeApp({
      id: 'done',
      name: '单位转换器',
      lastOpenedAt: 50,
    })
    const pendingDisk = makeApp({
      id: 'done',
      name: '单位转换器',
      createPending: true,
    })
    const other = makeApp({ id: 'other', name: '记花销' })
    const merged = preferLauncherRevealInCatalog([revealed, other], [
      pendingDisk,
      other,
    ])
    assert.equal(shouldHideFromLauncher(merged[0]!), false)
    assert.equal(merged[0]!.createPending, undefined)
    assert.equal(merged[0]!.lastOpenedAt, 50)
  })

  it('does not un-hide an archived disk row during catalog prefer', () => {
    const memory = makeApp({ id: 'x', name: '旧账本' })
    const archived = makeApp({
      id: 'x',
      name: '旧账本',
      archivedAt: 9,
      createPending: true,
    })
    const merged = preferLauncherRevealInCatalog([memory], [archived])
    assert.equal(merged[0], archived)
  })


  it('groupAppsByCategory sorts and puts 未分类 last', () => {
    const groups = groupAppsByCategory([
      makeApp({ id: '1', name: 'a', category: '工作', updatedAt: 1 }),
      makeApp({ id: '2', name: 'b', updatedAt: 3 }),
      makeApp({ id: '3', name: 'c', category: '工作', updatedAt: 5 }),
    ])
    assert.equal(groups[0].category, '工作')
    assert.deepEqual(
      groups[0].apps.map((a) => a.id),
      ['3', '1'],
    )
    assert.equal(groups[1].category, uncategorizedLabel())
  })

  it('category directory union with apps', () => {
    rememberCategory('娱乐')
    rememberCategory('工作')
    const names = listCategoryNames([
      makeApp({ id: '1', name: 'x', category: '学习' }),
      makeApp({ id: '2', name: 'y', category: '工作' }),
    ])
    assert.deepEqual(names, ['学习', '娱乐', '工作'].sort((a, b) =>
      a.localeCompare(b, 'zh-CN'),
    ))
    removeCategoryFromDirectory('娱乐')
    const raw = localStorage.getItem(APP_CATEGORIES_KEY)
    assert.ok(raw)
    assert.ok(!JSON.parse(raw).includes('娱乐'))
  })
})
