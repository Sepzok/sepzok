import { readRunnerFrameSource } from '../../../scripts/lib/read-app-source.mjs'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { readInUseHomeViewSource } from '../../views/home/readInUseHomeViewSource.mjs'
import { afterEach, beforeEach, describe, it } from 'node:test'
import { clearIssueJournal, listIssues } from './issueJournal.ts'
import {
  __resetHostMainThreadForTests,
  noteHostInput,
} from './hostMainThread.ts'
import {
  __resetShellDebugRingForTests,
  getShellDebugRing,
} from './shellDebug.ts'
import {
  __resetHostPagePerfForTests,
  beginHostPagePerf,
  currentHostPagePerf,
  endHostPagePerf,
  getHostPagePerfRing,
  markHostPagePerf,
  measureHostPagePerf,
} from './hostPagePerf.ts'
import { addHostWork } from './hostWork.ts'

const originalLocalStorage = globalThis.localStorage

function mockLocalStorage(seed: Record<string, string> = {}) {
  const store = new Map(Object.entries(seed))
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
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
    },
  })
}

beforeEach(() => {
  mockLocalStorage()
  clearIssueJournal()
  __resetShellDebugRingForTests()
  __resetHostMainThreadForTests()
  __resetHostPagePerfForTests()
})

afterEach(() => {
  __resetHostPagePerfForTests()
  __resetHostMainThreadForTests()
  clearIssueJournal()
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: originalLocalStorage,
  })
})

describe('hostPagePerf', () => {
  it('records tap → marks → summary without journaling', () => {
    const id = beginHostPagePerf({
      via: 'tab',
      from: 'home',
      to: 'library',
      view: 'library',
    })
    markHostPagePerf('navigate', { from: 'scene', to: 'library' })
    markHostPagePerf('commit', { view: 'library', role: 'center' })
    markHostPagePerf('paint', { view: 'library' })
    markHostPagePerf('frame2', { view: 'library' })
    assert.equal(currentHostPagePerf(), null)
    const summary = getHostPagePerfRing().at(-1)
    assert.ok(summary)
    assert.equal(summary!.id, id)
    assert.equal(summary!.from, 'home')
    assert.equal(summary!.to, 'library')
    assert.equal(typeof summary!.marks.paint, 'number')
    assert.equal(typeof summary!.marks.frame2, 'number')
    assert.equal(listIssues().length, 0)
    const phases = getShellDebugRing().map((row) => row.phase)
    assert.ok(phases.includes('tab_switch'))
    assert.ok(phases.includes('tab_painted'))
  })

  it('ignores ordinary marks without a session, logs peek loose marks', () => {
    const logs: string[] = []
    const orig = console.info
    console.info = (...args: unknown[]) => {
      logs.push(String(args[0] ?? ''))
    }
    try {
      markHostPagePerf('commit', { view: 'library' })
      markHostPagePerf('peek_start', { side: 'after', to: 'library' })
    } finally {
      console.info = orig
    }
    assert.equal(currentHostPagePerf(), null)
    assert.equal(
      logs.some((line) => line.includes('commit')),
      false,
    )
    assert.equal(
      logs.some((line) => line.includes('peek_start')),
      true,
    )
  })

  it('throttles repeated host work marks on the console', () => {
    const logs: string[] = []
    const orig = console.info
    console.info = (...args: unknown[]) => {
      logs.push(String(args[0] ?? ''))
    }
    try {
      beginHostPagePerf({
        via: 'navigate',
        from: 'scene',
        to: 'library',
        view: 'library',
      })
      for (let i = 0; i < 8; i += 1) {
        markHostPagePerf('home_list', { n: i + 1, dur: 20 })
      }
    } finally {
      console.info = orig
    }
    const workLogs = logs.filter((line) => line.includes('home_list'))
    assert.equal(workLogs.length, 1)
  })

  it('merges a swipe begin into a just-started tab session', () => {
    beginHostPagePerf({ via: 'tab', from: 'home', to: 'settings' })
    const id = beginHostPagePerf({
      via: 'swipe',
      from: 'home',
      to: 'settings',
    })
    const session = currentHostPagePerf()
    assert.ok(session)
    assert.equal(session!.id, id)
    assert.equal(session!.via, 'swipe')
    assert.equal(getHostPagePerfRing().length, 0)
    assert.ok(session!.marks.some((row) => row.mark === 'begin_merge'))
  })

  it('measureHostPagePerf attaches duration', () => {
    beginHostPagePerf({ via: 'navigate', from: 'home', to: 'run' })
    const value = measureHostPagePerf('srcdoc_build', () => 7, { bytes: 12 })
    assert.equal(value, 7)
    const row = currentHostPagePerf()?.marks.find((m) => m.mark === 'srcdoc_build')
    assert.ok(row)
    assert.equal(typeof row!.data?.dur, 'number')
    assert.equal(row!.data?.bytes, 12)
  })

  it('endHostPagePerf writes one summary', () => {
    beginHostPagePerf({ via: 'tab', from: 'library', to: 'discover' })
    markHostPagePerf('navigate')
    endHostPagePerf('test')
    assert.equal(currentHostPagePerf(), null)
    assert.equal(getHostPagePerfRing().length, 1)
    assert.equal(getHostPagePerfRing()[0]!.to, 'discover')
    endHostPagePerf('again')
    assert.equal(getHostPagePerfRing().length, 1)
    assert.equal(listIssues().length, 0)
  })

  it('does not spend a tab press on a boot session', () => {
    noteHostInput('tab', { to: 'library' })
    beginHostPagePerf({ via: 'boot', from: 'launch', to: 'app' })
    assert.equal(
      currentHostPagePerf()?.marks.some((m) => m.mark === 'input_delay'),
      false,
    )
    beginHostPagePerf({ via: 'tab', from: 'home', to: 'library' })
    assert.ok(
      currentHostPagePerf()?.marks.some((m) => m.mark === 'input_delay'),
    )
  })

  it('attaches input delay from a pending tab press', () => {
    noteHostInput('tab', { to: 'library' })
    beginHostPagePerf({ via: 'tab', from: 'home', to: 'library' })
    const row = currentHostPagePerf()?.marks.find((m) => m.mark === 'input_delay')
    assert.ok(row)
    assert.equal(typeof row!.data?.delay, 'number')
    assert.equal(row!.data?.to, 'library')
  })

  it('attributes a longtask to named work on this page', () => {
    beginHostPagePerf({ via: 'tab', from: 'home', to: 'library' })
    addHostWork('library_view', 80)
    addHostWork('icon_svg', 12)
    addHostWork('icon_svg', 10)
    markHostPagePerf('longtask', { dur: 1500, name: 'self' })
    const row = currentHostPagePerf()?.marks.find((m) => m.mark === 'longtask')
    assert.ok(row)
    assert.equal(row!.data?.after, 'icon_svg')
    assert.match(String(row!.data?.work ?? ''), /library_view:1\/80/)
    assert.match(String(row!.data?.work ?? ''), /icon_svg:2\/22/)
    endHostPagePerf('test')
    const summary = getHostPagePerfRing().at(-1)
    assert.ok(summary)
    assert.equal(summary!.work?.library_view?.max, 80)
    assert.equal(summary!.longtasks[0]?.after, 'icon_svg')
    assert.match(summary!.workLabel ?? '', /library_view/)
  })

  it('journals a slow page session so upload has a pending row', async () => {
    beginHostPagePerf({ via: 'tab', from: 'home', to: 'library' })
    markHostPagePerf('longtask', { dur: 1500, name: 'self' })
    await new Promise((resolve) => setTimeout(resolve, 20))
    endHostPagePerf('test')
    const issues = listIssues()
    assert.equal(issues.length, 1)
    assert.match(issues[0]!.message, /host_jank page tab/)
    assert.ok(issues[0]!.tags.includes('perf'))
  })

  it('wires tab switch and page-ready marks', () => {
    const here = dirname(fileURLToPath(import.meta.url))
    const read = (rel: string) => readFileSync(join(here, rel), 'utf8')
    assert.match(read('../../app/useAppNavigation.ts'), /beginHostPagePerf/)
    assert.match(read('../../main.tsx'), /installHostMainThreadWatch/)
    assert.match(read('../../main.tsx'), /installHostPagePerfWatch/)
    assert.match(read('../../components/LauncherDock.tsx'), /data-shell-tab/)
    assert.match(read('../../app/useAppNavigation.ts'), /markHostPagePerf\('navigate'/)
    assert.match(read('../../app/HostSwipePage.tsx'), /useHostPagePerfMount/)
    assert.match(read('../../views/LibraryView.tsx'), /library_ready/)
    assert.match(read('../../views/LibraryView.tsx'), /library_body_wait/)
    assert.match(
      read('../../views/LibraryView.tsx'),
      /useHostWorkLayout\('library_view'[\s\S]*paneActive\)/,
    )
    assert.match(
      readInUseHomeViewSource(),
      /useHostWorkLayout\('home_list'[\s\S]*paneActive\)/,
    )
    assert.match(
      read('../../views/library/LibraryAppsShelf.tsx'),
      /useHostWorkLayout\('library_shelf'[\s\S]*paneActive\)/,
    )
    assert.match(
      read('../../views/DiscoverView.tsx'),
      /useHostWorkLayout\('discover_view'[\s\S]*paneActive\)/,
    )
    assert.match(
      read('../../components/OfficialAppsPanel.tsx'),
      /useHostWorkLayout\('official_panel'[\s\S]*paneActive\)/,
    )
    assert.match(
      read('../../views/SettingsView.tsx'),
      /useHostWorkLayout\('settings_view'[\s\S]*paneActive\)/,
    )
    assert.match(read('../appIcons/catalog.ts'), /addHostWork\('icon_svg'/)
    assert.match(read('../appIcons/iconPngCache.ts'), /hydrateAppIconPngs/)
    assert.match(read('../../views/DiscoverView.tsx'), /discover_ready/)
    assert.match(read('../../views/DiscoverView.tsx'), /discover_body_wait/)
    assert.match(read('../../views/SettingsView.tsx'), /settings_body_ready/)
    assert.match(read('../../views/RunView.tsx'), /run_host_ready/)
    const runner = readRunnerFrameSource()
    assert.match(runner, /srcdoc_build/)
    assert.match(runner, /iframe_load/)
    assert.match(runner, /if \(!event\.currentTarget\.srcdoc\) return/)
    assert.match(
      runner,
      /if \(cancelled\) return\s+markHostPagePerf\('srcdoc_storage'/,
    )
  })
})
