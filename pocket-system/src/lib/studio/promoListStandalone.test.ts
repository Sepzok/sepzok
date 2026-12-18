/**
 * The recorded 购物清单 / Shopping list is a complete app on its own. This runs
 * all scripts named in its index.html against a tiny page stand-in with and
 * without 记花销 / Spending log, so "works without the other app" is measured on
 * the shipped recordings, not read off a rule.
 */
import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import { createContext, runInContext } from 'node:vm'
import { loadPromoReplayFixture, uninstallCreateReplay } from './createReplay.ts'
import { completionToOpenAi } from './createReplayLoopDoc.ts'
import { promoLedgerActionId, promoLedgerAnswerId } from './promoPair.ts'
import { setLocaleForTests } from '../i18n/runtime.ts'
import type { CreateReplayFixture } from './createReplayTypes.ts'

afterEach(() => {
  uninstallCreateReplay()
  setLocaleForTests('zh-CN')
})

/** Files as the recording leaves them: write_file (chunks append), then edit_file in order. */
function finalFiles(fixture: CreateReplayFixture): Record<string, string> {
  const files: Record<string, string> = {}
  for (const phase of ['layout', 'layoutIterate', 'fill', 'fillIterate'] as const) {
    for (const c of fixture[phase]?.completions ?? []) {
      const payload = completionToOpenAi(c, 1)
      for (const tc of payload.choices[0]?.message.tool_calls ?? []) {
        let args: {
          path?: string
          contents?: string
          append?: boolean
          old_string?: string
          new_string?: string
        }
        try {
          args = JSON.parse(tc.function.arguments || '{}')
        } catch {
          continue
        }
        const path = String(args.path || '')
        if (!path) continue
        if (tc.function.name === 'write_file') {
          const body = typeof args.contents === 'string' ? args.contents : ''
          files[path] = args.append === true ? (files[path] ?? '') + body : body
        } else if (
          tc.function.name === 'edit_file' &&
          typeof args.old_string === 'string' &&
          typeof args.new_string === 'string' &&
          (files[path] ?? '').includes(args.old_string)
        ) {
          files[path] = files[path].replace(args.old_string, args.new_string)
        } else if (tc.function.name === 'delete_file') {
          delete files[path]
        }
      }
    }
  }
  return files
}

type Node = {
  id?: string
  tagName: string
  className: string
  textContent: string
  innerHTML: string
  value: string
  hidden: boolean
  checked: boolean
  type: string
  dataset: Record<string, string>
  children: Node[]
  listeners: Record<string, Array<(ev?: unknown) => void>>
  appendChild: (child: Node) => Node
  addEventListener: (type: string, fn: (ev?: unknown) => void) => void
  setAttribute: (name: string, value: string) => void
  focus: () => void
  classList: {
    toggle: (cls: string, force?: boolean) => boolean
    add: (...cls: string[]) => void
    remove: (...cls: string[]) => void
    contains: (cls: string) => boolean
  }
}

function node(tag = 'div', id?: string, hidden = false): Node {
  let text = ''
  let html = ''
  const classes = new Set<string>()
  const syncClass = () => {
    self.className = [...classes].join(' ')
  }
  const self: Node = {
    id,
    tagName: tag.toUpperCase(),
    className: '',
    get textContent() {
      return text
    },
    set textContent(value: string) {
      text = String(value ?? '')
      self.children = []
    },
    get innerHTML() {
      return html
    },
    set innerHTML(value: string) {
      html = String(value ?? '')
      if (html === '') {
        text = ''
        self.children = []
      }
    },
    value: '',
    hidden,
    checked: false,
    type: '',
    dataset: {},
    children: [],
    listeners: {},
    appendChild(child) {
      self.children.push(child)
      return child
    },
    addEventListener(type, fn) {
      ;(self.listeners[type] ??= []).push(fn)
    },
    setAttribute() {},
    focus() {},
    classList: {
      toggle(cls, force) {
        const next = force ?? !classes.has(cls)
        if (next) classes.add(cls)
        else classes.delete(cls)
        syncClass()
        return next
      },
      add(...cls) {
        for (const c of cls) classes.add(c)
        syncClass()
      },
      remove(...cls) {
        for (const c of cls) classes.delete(c)
        syncClass()
      },
      contains(cls) {
        return classes.has(cls)
      },
    },
  }
  return self
}

function findCheckbox(el: Node): Node | null {
  if (el.type === 'checkbox') return el
  for (const child of el.children) {
    const found = findCheckbox(child)
    if (found) return found
  }
  return null
}

function parseHtmlNodes(html: string): Record<string, Node> {
  const byId: Record<string, Node> = {}
  const tagRe = /<([a-z0-9-]+)\b([^>]*)>/gi
  let m: RegExpExecArray | null
  while ((m = tagRe.exec(html))) {
    const tag = m[1]
    const attrs = m[2] || ''
    const idMatch = /\bid=["']([^"']+)["']/i.exec(attrs)
    if (!idMatch) continue
    const id = idMatch[1]
    const hidden = /\bhidden\b/i.test(attrs)
    byId[id] = node(tag, id, hidden)
  }
  return byId
}

function scriptPathsFromHtml(html: string): string[] {
  const out: string[] = []
  const re = /<script\b[^>]*src=["']([^"']+)["'][^>]*>/gi
  let m: RegExpExecArray | null
  while ((m = re.exec(html))) {
    const src = m[1].replace(/^\.\//, '')
    if (src) out.push(src)
  }
  return out
}

type Peer = (name: string) => Promise<unknown>

/** Runs the app scripts once the page exists; `peer` answers sepzok.capability.invoke (absent when null). */
async function openList(files: Record<string, string>, peer: Peer | null) {
  const html = files['index.html'] || ''
  const byId = parseHtmlNodes(html)
  const store: Record<string, string> = {}
  const warns: unknown[][] = []
  const invoked: string[] = []
  const documentListeners: Record<string, Array<() => void>> = {}
  const sepzokObj = peer
    ? {
        capability: {
          invoke: (_connectionId: string, name: string) => {
            invoked.push(name)
            return peer(name)
          },
        },
      }
    : undefined
  const winObj: Record<string, unknown> = {
    addEventListener() {},
    sepzok: sepzokObj,
  }
  const context = createContext({
    document: {
      hidden: false,
      getElementById: (id: string) => byId[id] ?? null,
      createElement: (tag: string) => node(tag),
      addEventListener: (type: string, fn: () => void) => {
        ;(documentListeners[type] ??= []).push(fn)
      },
    },
    window: winObj,
    localStorage: {
      getItem: (key: string) => store[key] ?? null,
      setItem: (key: string, value: string) => {
        store[key] = value
      },
    },
    console: { warn: (...args: unknown[]) => warns.push(args), log() {} },
    sepzok: sepzokObj,
    setTimeout,
    clearTimeout,
    Promise,
    Number,
    Math,
    Date,
  })
  const scripts = scriptPathsFromHtml(html)
  for (const path of scripts) {
    if (files[path]) runInContext(files[path], context, { filename: path })
  }
  const settle = () => new Promise((resolve) => setTimeout(resolve, 20))
  await settle()
  const rows = () => byId.list?.children ?? []
  const check = async (index: number) => {
    const row = rows()[index]
    const box = findCheckbox(row)
    assert.ok(box, 'row must contain a checkbox')
    box.checked = true
    for (const fn of box.listeners.change ?? []) fn({ target: box })
    await settle()
  }
  const totalBox = byId['week-total-box'] ?? byId['weekTotal'] ?? byId['week-total']
  const totalValue = byId['week-total'] ?? byId['weekTotalValue'] ?? totalBox
  const hint = byId.hint
  return { byId, totalBox, totalValue, hint, rows, check, warns, invoked, store }
}

/** What the library answers when the connection id resolves at call time and nothing is installed. */
function notInstalled(): Error & { code: string } {
  return Object.assign(new Error('对方应用未安装：pkg:ledger.spend'), { code: 'not_installed' })
}

describe('the recorded 购物清单 stands alone', () => {
  it('with no 记花销 it lists, checks off, hides the total and stays silent', async () => {
    setLocaleForTests('zh-CN')
    const ledger = await loadPromoReplayFixture('promo-s3-ledger')
    const actionId = promoLedgerActionId(ledger)
    const files = finalFiles(await loadPromoReplayFixture('promo-s4-list'))
    const app = await openList(files, async () => {
      throw notInstalled()
    })
    assert.equal(app.rows().length, 1)
    assert.equal(app.totalBox.hidden, true, 'the total block is not shown')
    await app.check(0)
    assert.match(app.rows()[0].className, /done|checked/, 'the row still checks off')
    assert.equal(app.hint.hidden, true, 'no hint or error line appears')
    assert.equal(app.hint.textContent, '')
    assert.deepEqual(app.warns, [], 'a missing peer is not logged as a failure')
    assert.ok(app.invoked.includes(actionId), 'the link is still attempted so it works once installed')
    assert.match(Object.values(app.store).join('\n'), /"done":true/, 'the check-off is saved')
  })

  it('with no capability bridge at all it behaves the same', async () => {
    setLocaleForTests('zh-CN')
    const files = finalFiles(await loadPromoReplayFixture('promo-s4-list'))
    const app = await openList(files, null)
    assert.equal(app.rows().length, 1)
    assert.equal(app.totalBox.hidden, true)
    await app.check(0)
    assert.match(app.rows()[0].className, /done|checked/)
    assert.equal(app.hint.hidden, true)
  })

  it('with 记花销 installed the link works: total shows and the push confirms', async () => {
    setLocaleForTests('zh-CN')
    const ledger = await loadPromoReplayFixture('promo-s3-ledger')
    const answerId = promoLedgerAnswerId(ledger)
    const files = finalFiles(await loadPromoReplayFixture('promo-s4-list'))
    const app = await openList(files, async (name) =>
      name === answerId
        ? { ok: true, kind: 'result', result: { type: 'data', json: { total: 88, count: 3 } } }
        : { ok: true, kind: 'opened' },
    )
    assert.equal(app.totalBox.hidden, false)
    assert.match(app.totalValue.textContent, /88/)
    await app.check(0)
    assert.equal(app.hint.hidden, false)
    assert.match(app.hint.textContent, /牛奶/)
  })

  it('a peer that is installed but fails is a real fault: one soft line, the list still works', async () => {
    setLocaleForTests('zh-CN')
    const files = finalFiles(await loadPromoReplayFixture('promo-s4-list'))
    const app = await openList(files, async () => {
      throw Object.assign(new Error('没有这个动作'), { code: 'no_route' })
    })
    await app.check(0)
    assert.match(app.rows()[0].className, /done|checked/)
    assert.equal(app.hint.hidden, false)
    assert.ok(app.hint.textContent.trim().length > 0)
  })
})
