import { readSettingsCss } from '../../../scripts/lib/read-settings-css.mjs'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, it } from 'node:test'
import {
  captureSettingsPageScroll,
  restoreSettingsPageScroll,
  settingsPageScroller,
} from './scrollRestore.ts'

const here = dirname(fileURLToPath(import.meta.url))

type FakeNode = {
  scrollTop: number
  classList: { contains: (name: string) => boolean }
  querySelector: (sel: string) => FakeNode | null
  closest: (sel: string) => FakeNode | null
  child: FakeNode | null
  parent: FakeNode | null
}

function fakeNode(className: string, scrollTop = 0): FakeNode {
  const names = className.split(/\s+/).filter(Boolean)
  const node: FakeNode = {
    scrollTop,
    classList: { contains: (name) => names.includes(name) },
    querySelector(sel) {
      if (sel !== '.settings-subpage-body') return null
      if (node.classList.contains('settings-subpage-body')) return node
      return node.child?.classList.contains('settings-subpage-body')
        ? node.child
        : null
    },
    closest(sel) {
      const name = sel.startsWith('.') ? sel.slice(1) : sel
      if (node.classList.contains(name)) return node
      return node.parent ? node.parent.closest(sel) : null
    },
    child: null,
    parent: null,
  }
  return node
}

function asParent(node: FakeNode): ParentNode {
  return node as unknown as ParentNode
}

function rootList(scrollTop: number): { page: FakeNode } {
  return { page: fakeNode('page settings-page host-page', scrollTop) }
}

function nestedPage(scrollTop: number): { page: FakeNode; body: FakeNode } {
  const page = fakeNode('page settings-page settings-page-immersed', 0)
  const body = fakeNode('settings-subpage-body', scrollTop)
  page.child = body
  body.parent = page
  return { page, body }
}

describe('settingsPageScroller', () => {
  it('uses the host page for the root list', () => {
    const { page } = rootList(240)
    assert.equal(settingsPageScroller(asParent(page)), page)
  })

  it('prefers the subpage body over the host page', () => {
    const { page, body } = nestedPage(80)
    assert.equal(settingsPageScroller(asParent(page)), body)
  })
})

describe('captureSettingsPageScroll / restoreSettingsPageScroll', () => {
  it('restores the captured offset onto a remounted scroller', () => {
    const store = new Map<string, number>()
    const first = rootList(320)
    captureSettingsPageScroll('root', asParent(first.page), store)
    const second = rootList(0)
    assert.equal(restoreSettingsPageScroll('root', asParent(second.page), store), true)
    assert.equal(second.page.scrollTop, 320)
  })

  it('does not write 0 into the store when restore runs on a missing page', () => {
    const store = new Map<string, number>()
    const page = nestedPage(0).page
    assert.equal(restoreSettingsPageScroll('modules', asParent(page), store), false)
    assert.equal(store.has('modules'), false)
    assert.equal(page.child?.scrollTop, 0)
  })

  it('leaves a never-visited child at 0 after capturing the parent', () => {
    const store = new Map<string, number>()
    const parent = rootList(260)
    captureSettingsPageScroll('root', asParent(parent.page), store)
    const child = nestedPage(0)
    assert.equal(
      restoreSettingsPageScroll('developer-hub', asParent(child.page), store),
      false,
    )
    assert.equal(child.body.scrollTop, 0)
    assert.equal(store.get('root'), 260)
  })
})

describe('SettingsView wiring', () => {
  const src = readFileSync(join(here, '../../views/SettingsView.tsx'), 'utf8')

  it('captures on commitPage before setPage, not in an effect cleanup', () => {
    assert.match(src, /const commitPage = useCallback/)
    assert.match(
      src,
      /captureSettingsPageScroll\(\s*cur,[\s\S]*pageElRef\.current,[\s\S]*scrollByPageRef\.current/,
    )
    assert.match(src, /setPage\(target\)/)
    assert.doesNotMatch(
      src,
      /return \(\) => \{[\s\S]{0,200}captureSettingsPageScroll/,
    )
    assert.equal((src.match(/\bsetPage\(/g) || []).length, 1)
  })

  it('restores after nested body is ready and applies immersion before paint', () => {
    assert.match(src, /const restoreKey =/)
    assert.match(
      src,
      /effectivePage === 'root' \|\| bodyReady \? effectivePage : null/,
    )
    assert.match(src, /restoreSettingsPageScroll\(\s*restoreKey/)
    assert.match(src, /useLayoutEffect\(\(\) => \{\s*onImmersionChange/)
  })

  it('applies immersion only when crossing the root boundary', () => {
    assert.match(src, /const immersed = page !== 'root'/)
    assert.match(src, /\[immersed, onImmersionChange\]/)
    assert.doesNotMatch(src, /\[page, onImmersionChange\]/)
  })

  it('reads the host runtime input once per page hop and shares it', () => {
    assert.equal((src.match(/collectHostRuntimeInput\(\)/g) || []).length, 1)
    assert.match(
      src,
      /useMemo\(\s*\(\) => collectHostRuntimeInput\(\),\s*\[page, pluginsTick, paneActive\],?\s*\)/,
    )
    assert.doesNotMatch(src, /useSyncExternalStore/)
    const settingsDir = join(here, '../../views/settings')
    for (const name of ['pageTitle.ts', 'kernelPages.tsx']) {
      assert.doesNotMatch(
        readFileSync(join(settingsDir, name), 'utf8'),
        /collectHostRuntimeInput/,
        `${name} must take the shared runtime input from the settings view`,
      )
    }
  })

  it('gates settings body on one shell paint, not per subpage', () => {
    assert.match(src, /useAfterHostPaint\('settings'\)/)
    assert.doesNotMatch(src, /useAfterHostPaint\(effectivePage\)/)
  })
})

describe('settings root scroller CSS', () => {
  it('makes the host page the overflow container', () => {
    const css = readSettingsCss()
    assert.match(
      css,
      /\.page\.settings-page\.host-page \{[^}]*overflow:\s*auto/s,
    )
    assert.match(
      css,
      /\.page\.settings-page\.host-page \{[^}]*height:\s*100%/s,
    )
  })
})
