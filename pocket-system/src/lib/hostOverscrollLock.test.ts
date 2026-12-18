import { readComponentsCss, readLibraryCss } from '../../scripts/lib/read-styles-source.mjs'
import { readSettingsCss } from '../../scripts/lib/read-settings-css.mjs'
import { readStudioCss } from '../../scripts/lib/read-studio-source.mjs'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, it } from 'node:test'
import { readStyleBundle } from '../styles/styleBundle.ts'

const here = dirname(fileURLToPath(import.meta.url))
const stylesRoot = join(here, '../styles')
const hostChrome = readStyleBundle(join(stylesRoot, 'host-chrome.css'))
const libraryCss = readLibraryCss()
const settingsCss = readSettingsCss()
const componentsCss = readComponentsCss()
const studioCss = readStudioCss()
const mainActivity = readFileSync(
  join(
    here,
    '../../apps/mobile-shell/android/app/src/main/java/app/sepzok/runtime/MainActivity.kt',
  ),
  'utf8',
)

function walkCss(dir: string, acc: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name)
    const st = statSync(path)
    if (st.isDirectory()) walkCss(path, acc)
    else if (name.endsWith('.css')) acc.push(path)
  }
  return acc
}

describe('host overscroll lock (wallpaper / elevated panes)', () => {
  it('locks the document so the page never rubber-bands over wallpaper', () => {
    assert.match(
      hostChrome,
      /html,\s*body\s*\{[^}]*overflow:\s*hidden[^}]*overflow:\s*clip[^}]*overscroll-behavior:\s*none/s,
    )
    assert.match(hostChrome, /#root\s*\{[^}]*overscroll-behavior:\s*none/s)
    assert.match(hostChrome, /\.app-shell\s*\{[^}]*overscroll-behavior:\s*none/s)
  })

  it('keeps app-shell main and pager panes as frames, not page scrollports', () => {
    assert.match(
      hostChrome,
      /\.app-shell\s*>\s*main\s*\{[^}]*overflow:\s*hidden[^}]*overflow:\s*clip/s,
    )
    assert.match(
      hostChrome,
      /\.shell-pager-pane\s*\{[^}]*overflow:\s*hidden/s,
    )
    assert.doesNotMatch(
      hostChrome,
      /\.app-shell\s*>\s*main\s*\{[^}]*overflow:\s*auto/s,
    )
    assert.doesNotMatch(
      hostChrome,
      /\.shell-pager-pane\s*\{[^}]*overflow:\s*auto/s,
    )
  })

  it('applies a global overscroll-behavior: none so scrollports cannot leak', () => {
    assert.match(
      hostChrome,
      /\/\* Host SPA: no rubber-band[\s\S]*?#root,\s*#root \*\s*\{\s*overscroll-behavior:\s*none;\s*\}/,
    )
  })

  it('keeps host-launcher-app as a fixed frame; pages inside own the scroll', () => {
    assert.match(
      hostChrome,
      /\.host-launcher-app\s*\{[^}]*overflow:\s*hidden[^}]*overscroll-behavior:\s*none/s,
    )
    assert.match(
      hostChrome,
      /\.host-launcher-app\s*>\s*\.host-page,\s*\.host-launcher-app\s*>\s*\.page\s*\{[^}]*overflow:\s*auto[^}]*overscroll-behavior:\s*none/s,
    )
    assert.match(
      hostChrome,
      /\.host-launcher-app\s*>\s*\.library-store\.host-page\s*\{[^}]*overflow:\s*hidden/s,
    )
  })

  it('scrolls manage (library) and chats inside the elevated sheet', () => {
    assert.match(
      libraryCss,
      /\.library-store\.host-page\s*\{[^}]*overflow:\s*hidden/s,
    )
    assert.match(
      libraryCss,
      /\.library-store\.host-page\s+\.store-shelf\s*\{[^}]*overscroll-behavior:\s*none/s,
    )
    assert.match(
      libraryCss,
      /\.host-chat-thread-list\s*\{[^}]*overscroll-behavior:\s*none/s,
    )
  })

  it('keeps settings as an inner scrollport with no bounce', () => {
    assert.match(
      settingsCss,
      /\.page\.settings-page\.host-page\s*\{[^}]*overscroll-behavior:\s*none/s,
    )
  })

  it('keeps create process and invite gate as page-local scrollports', () => {
    assert.match(
      studioCss,
      /\.studio-create-process-scroll\s*\{[^}]*overflow:\s*auto/s,
    )
    assert.match(
      componentsCss,
      /\.page\.invite-gate-page\s*\{[^}]*overflow:\s*auto[^}]*overscroll-behavior:\s*none/s,
    )
  })

  it('disables Android WebView outer overscroll', () => {
    assert.match(mainActivity, /webView\.overScrollMode\s*=\s*View\.OVER_SCROLL_NEVER/)
  })

  it('does not leave host-chrome scrollports without overscroll-behavior nearby', () => {
    // Global * { overscroll-behavior: none } is the contract; still require
    // elevated launcher + document locks so a future delete of * cannot regress alone.
    const required = [
      /html,\s*body\s*\{[^}]*overscroll-behavior:\s*none/s,
      /\.host-launcher-app\s*\{[^}]*overflow:\s*hidden/s,
      /#root,\s*#root \*\s*\{\s*overscroll-behavior:\s*none;\s*\}/,
    ]
    for (const re of required) assert.match(hostChrome, re)

    // Inventory: global lock must stay in host-chrome only (one place to delete = red).
    const files = walkCss(stylesRoot)
    assert.ok(files.length > 10, 'expected host style tree')
    const lockFiles = files.filter((f) => {
      const css = readFileSync(f, 'utf8')
      return /#root,\s*#root \*\s*\{\s*overscroll-behavior:\s*none;\s*\}/.test(css)
    })
    const lockPaths = lockFiles.map((f) => relative(stylesRoot, f))
    assert.equal(lockPaths.length, 1, 'only one stylesheet may define the global overscroll lock')
    assert.match(lockPaths[0], /^host-chrome(?:\.css|[\\/])/)
    assert.match(
      hostChrome,
      /#root,\s*#root \*\s*\{\s*overscroll-behavior:\s*none;\s*\}/,
    )
  })
})
