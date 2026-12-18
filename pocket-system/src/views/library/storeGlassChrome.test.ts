import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, it } from 'node:test'

// 「清透玻璃」商店守卫：商店的外壳、行卡片、详情只读 --glass-* 令牌，没有不透明白板，
// 模糊只在绘制探测通过之后，不用 Chromium 97 之后才有的特性，不新增 999px 圆角，
// 异步出现的内容不挪动已有可点元素。锁合同，不锁像素值。

const here = dirname(fileURLToPath(import.meta.url))
const stylesDir = join(here, '../../styles')

function strip(css: string) {
  return css.replace(/\/\*[\s\S]*?\*\//g, '')
}

const IMPORT_RE = /@import\s+['"]([^'"]+)['"]\s*;/g

/** library.css 的 @import 里 store-* 文件，按导入顺序拼接（顺序即层叠顺序）。 */
function readStoreFiles(): Array<{ name: string; css: string }> {
  const index = readFileSync(join(stylesDir, 'library.css'), 'utf8')
  const out: Array<{ name: string; css: string }> = []
  for (const m of index.matchAll(IMPORT_RE)) {
    const rel = m[1]
    if (!/\/store-[a-z-]+\.css$/.test(rel)) continue
    out.push({ name: rel, css: readFileSync(join(stylesDir, rel), 'utf8') })
  }
  return out
}

function ruleBodies(css: string, selector: string): string[] {
  const out: string[] = []
  for (const rule of strip(css).split('}')) {
    const [head, body] = rule.split('{')
    if (body === undefined) continue
    if (head.split(',').some((s) => s.trim() === selector)) out.push(body)
  }
  return out
}

const files = readStoreFiles()
const all = files.map((f) => f.css).join('\n')
const read = (rel: string) => readFileSync(join(here, rel), 'utf8')

describe('store glass chrome', () => {
  it('library.css imports shell, cards and detail after the generic library sheets', () => {
    assert.deepEqual(
      files.map((f) => f.name),
      [
        './library/store-shell.css',
        './library/store-cards.css',
        './library/store-detail.css',
      ],
    )
    const index = readFileSync(join(stylesDir, 'library.css'), 'utf8')
    assert.ok(
      index.indexOf("'./library/store-shell.css'") > index.indexOf('library-composer.css'),
      'store sheets must come after the generic library sheets',
    )
  })

  it('has no opaque plates, old slab tokens, hard-coded colors or 999px radii', () => {
    for (const { name, css } of files) {
      const bare = strip(css)
      assert.doesNotMatch(bare, /(?<![-\w])white(?![-\w])/i, `${name} uses a white plate`)
      assert.doesNotMatch(
        bare,
        /--color-bg-panel|--color-bg-elevated|--depth-card|--depth-sheen|--depth-control/,
        `${name} reads the pre-glass slab`,
      )
      assert.doesNotMatch(bare, /999px/, `${name} adds a 999px radius`)
      // 色值只允许出现在遮罩（只取透明度，不画色）。
      for (const decl of bare.split(';')) {
        if (/mask-image\s*:/.test(decl)) continue
        assert.doesNotMatch(decl, /#[0-9a-f]{3,8}\b|rgba?\(\s*\d/i, `${name}: literal color in "${decl.trim()}"`)
      }
    }
  })

  it('blur only sits under the paint probe', () => {
    for (const { name, css } of files) {
      for (const rule of strip(css).split('}')) {
        const [head, body] = rule.split('{')
        if (body === undefined || !/backdrop-filter\s*:(?!\s*none)/.test(body)) continue
        assert.match(head.trim(), /html\[data-backdrop-paint='ok'\]/, `${name}: ungated blur on ${head.trim()}`)
      }
    }
  })

  it('stays inside Chromium 97: no :has(), container queries, @layer or color-mix', () => {
    const bare = strip(all)
    assert.doesNotMatch(bare, /:has\(/)
    assert.doesNotMatch(bare, /@container|container-type|container-name/)
    assert.doesNotMatch(bare, /@layer/)
    assert.doesNotMatch(bare, /color-mix\(/)
  })

  it('cards, rows and the detail read the glass card tokens', () => {
    for (const sel of ['.store-row', '.library-app-detail']) {
      const body = ruleBodies(all, sel).join('\n')
      assert.match(body, /background-color:\s*var\(--glass-card-bg\)/, `${sel} plate`)
      assert.match(body, /border:\s*1px solid var\(--glass-card-border\)/, `${sel} edge`)
    }
    for (const sel of ['.store-shelf-empty-wrap', '.library-update-hint']) {
      const body = ruleBodies(all, sel).join('\n')
      assert.match(body, /var\(--glass-card-bg\)/, `${sel} plate`)
    }
    assert.match(ruleBodies(all, '.library-batch-bar').join('\n'), /var\(--glass-control-bg\)/)
  })

  it('row title is single-line, subtitle weak, icon rounded like the home grid', () => {
    const title = ruleBodies(all, '.store-row-title').join('\n')
    assert.match(title, /white-space:\s*nowrap/)
    assert.match(title, /text-overflow:\s*ellipsis/)
    assert.match(title, /color:\s*var\(--glass-ink\)/)
    const sub = ruleBodies(all, '.store-row-subtitle').join('\n')
    assert.match(sub, /color:\s*var\(--glass-ink-muted\)/)
    const fontSize = sub.match(/font-size:\s*([^;]+);/)?.[1].trim()
    assert.equal(fontSize, 'var(--glass-font-tip)', 'subtitle is at least 12px (tip = 13px)')
    const icon = ruleBodies(all, '.store-row-icon').join('\n')
    assert.match(icon, /border-radius:\s*var\(--icon-radius/)
    assert.match(icon, /box-shadow:\s*var\(--depth-icon\)/)
  })

  it('list rows are touch-sized and the virtual list keeps its 72px pitch', () => {
    assert.match(ruleBodies(all, '.store-row').join('\n'), /min-height:\s*64px/)
    const virtual = ruleBodies(all, '.virtual-host-list-row > .store-row').join('\n')
    assert.match(virtual, /height:\s*64px/)
    assert.match(virtual, /margin:\s*0 16px 8px/)
    const shelf = read('./LibraryAppsShelf.tsx')
    assert.match(shelf, /const HOST_LIST_ROW_HEIGHT = 72\b/)
  })

  it('action buttons: one height and one minimum width per role, primary is the gradient capsule', () => {
    const group = ruleBodies(all, '.store-row-action .btn').join('\n')
    assert.match(group, /height:\s*var\(--glass-h-ghost\)/)
    assert.match(group, /min-width:\s*var\(--store-btn-min-width\)/)
    assert.match(group, /border-radius:\s*var\(--glass-radius-pill\)/)
    assert.doesNotMatch(group, /overflow:\s*hidden/, 'btn-sm keeps its 44px hit area on ::after')
    const primary = ruleBodies(all, '.store-row-action .btn.btn-primary').join('\n')
    assert.match(primary, /background-image:\s*var\(--glass-primary-bg\)/)
    assert.match(primary, /box-shadow:\s*var\(--glass-primary-shadow\)/)
    // 行内按钮和详情按钮是同一组规则，不会各写各的尺寸。
    const detail = ruleBodies(all, '.library-app-detail-actions .btn').join('\n')
    assert.equal(detail, group)
    const compose = ruleBodies(all, '.library-store .chats-compose.btn').join('\n')
    assert.match(compose, /height:\s*var\(--glass-primary-height\)/)
  })

  it('status is a weak tag, a different shape from the button capsule', () => {
    const tag = ruleBodies(all, '.store-tag').join('\n')
    assert.match(tag, /border-radius:\s*var\(--glass-radius-seg-inner\)/)
    assert.match(tag, /background-color:\s*var\(--glass-tag-bg\)/)
    const status = ruleBodies(all, '.store-tag--status').join('\n')
    assert.match(status, /var\(--glass-ink-muted\)/)
    assert.doesNotMatch(status, /pill/)
    const parts = read('../../components/store/StoreParts.tsx')
    assert.match(parts, /store-tag--status/)
  })

  it('category strip is a glass-chip row: snap, trailing fade, never crops a label', () => {
    const strip_ = ruleBodies(all, '.library-category-chips').join('\n')
    assert.match(strip_, /overflow-x:\s*auto/)
    assert.match(strip_, /scroll-snap-type:\s*x proximity/)
    assert.match(strip_, /mask-image:\s*linear-gradient\(to right,\s*#000 calc\(100% - 28px\),\s*transparent\)/)
    assert.match(strip_, /padding:\s*2px 28px 4px 0/, 'the last chip clears the fade')
    const chip = ruleBodies(all, '.library-category-chip').join('\n')
    assert.match(chip, /height:\s*var\(--glass-h-chip\)/)
    assert.match(chip, /min-width:\s*var\(--glass-chip-min-width\)/)
    assert.match(chip, /scroll-snap-align:\s*start/)
    assert.match(chip, /background-color:\s*var\(--glass-chip-bg\)/)
    const on = ruleBodies(all, '.library-category-chip.active').join('\n')
    assert.match(on, /background-color:\s*var\(--glass-accent-soft\)/)
    assert.match(on, /border-color:\s*var\(--glass-accent-edge\)/)
    // 分类弹窗里的分类条换行排布，不横滚也不渐隐。
    const modal = ruleBodies(all, '.modal-category-chips').join('\n')
    assert.match(modal, /flex-wrap:\s*wrap/)
    assert.match(modal, /mask-image:\s*none/)
  })

  it('detail: the fold toggle keeps its corner, the hero reserves its room', () => {
    const fold = ruleBodies(all, '.store-detail-fold').join('\n')
    assert.match(fold, /position:\s*absolute/)
    assert.match(fold, /top:\s*0/)
    assert.match(fold, /right:\s*0/)
    const head = ruleBodies(all, '.store-detail-hero-head').join('\n')
    assert.match(head, /padding-right:\s*40px/)
    const desc = ruleBodies(all, '.library-app-detail-desc').join('\n')
    assert.match(desc, /-webkit-line-clamp:\s*3/)
    assert.match(ruleBodies(all, '.library-app-detail-desc.is-open').join('\n'), /-webkit-line-clamp:\s*unset/)
    const parts = read('../../components/store/StoreParts.tsx')
    assert.match(parts, /aria-expanded=\{open\}/)
    assert.match(parts, /library\.detail\.descExpand/)
    assert.match(parts, /library\.detail\.descCollapse/)
    // 读取中 / 无内容占固定高度，数据到了下方不跳。
    assert.match(ruleBodies(all, '.library-app-detail-empty').join('\n'), /min-height:\s*44px/)
  })

  it('animation is short and switched off under prefers-reduced-motion', () => {
    for (const { name, css } of files) {
      for (const m of strip(css).matchAll(/transition:[^;]*?(\d+)ms/g)) {
        assert.ok(Number(m[1]) <= 300, `${name}: transition longer than 300ms`)
      }
    }
    assert.match(strip(all), /@media \(prefers-reduced-motion: reduce\)/)
  })

  it('the store view files stay split: header and dialogs are not inlined in LibraryView', () => {
    const view = read('../LibraryView.tsx')
    assert.match(view, /<LibraryStoreHeader/)
    assert.match(view, /<LibraryStoreDialogs/)
    assert.doesNotMatch(view, /className="host-page-head host-page-head-back/)
    assert.match(read('./LibraryStoreHeader.tsx'), /className=\{`host-page-head host-page-head-back/)
  })
})
