// 对话面（首页底部对话浮层、创作对话页、空态、输入条）的清透玻璃合同。
// 锁机制：底板读 --glass-*、快捷回复走 glass-chip、气泡内小按钮同一档、空态有快速开始。
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, it } from 'node:test'
import { categoriesForGuide } from '../lib/createGuide/taxonomy.ts'
import {
  CREATE_IM_QUICK_START_CATEGORY_IDS,
  resolveCreateImQuickStarts,
} from '../lib/studio/createImQuickStarts.ts'

const here = dirname(fileURLToPath(import.meta.url))
const root = join(here, '../..')
const read = (rel: string) => readFileSync(join(root, rel), 'utf8')
const strip = (css: string) => css.replace(/\/\*[\s\S]*?\*\//g, '')

/** 本线负责的对话面样式文件。 */
const CHAT_CSS = [
  'src/styles/chat.css',
  'src/components/host-voice-chat-surface.css',
  'src/components/composer/voice-first-composer.css',
  'src/styles/voice-hold-cue.css',
  'src/styles/studio/studio-chat-empty.css',
  'src/styles/studio/studio-im-transcript.css',
  'src/components/ChoiceReplyField.css',
  'src/styles/remember-ask-card.css',
]

describe('chat glass surface', () => {
  it('home sheet content does not repaint the glass panel with the opaque chat sheet colour', () => {
    const css = strip(read('src/components/host-voice-chat-surface.css'))
    const withoutPageForm = css.replace(
      /\.host-voice-chat-surface:not\(\.host-root-voice-chat-sheet\)\s*\{[^}]*\}/,
      '',
    )
    assert.doesNotMatch(withoutPageForm, /--chat-sheet-bg/)
  })

  it('chat surfaces use no opaque white and no pill radius literal', () => {
    for (const rel of CHAT_CSS) {
      const css = strip(read(rel))
      assert.doesNotMatch(css, /#fff(?:fff)?\b|\bwhite\b(?!-)|rgb\(\s*255\s*,\s*255\s*,\s*255\s*\)/i, `${rel} opaque white`)
      if (rel.endsWith('studio-im-transcript.css')) continue
      assert.doesNotMatch(css, /border-radius:\s*999px/, `${rel} pill radius must read --glass-radius-pill`)
    }
  })

  it('backdrop blur in chat surfaces only sits under the paint probe', () => {
    for (const rel of CHAT_CSS) {
      const css = strip(read(rel))
      for (const block of css.split('}')) {
        if (!/backdrop-filter/.test(block)) continue
        assert.match(block, /data-backdrop-paint='ok'/, `${rel} backdrop-filter outside probe`)
      }
    }
  })

  it('home sheet quick replies are glass chips', () => {
    const tsx = read('src/views/library/HostRootVoiceChatPage.tsx')
    const chips = tsx.match(/className="host-voice-chat-empty-chip(?!-)[^"]*"/g) ?? []
    assert.ok(chips.length >= 2)
    for (const c of chips) assert.match(c, /glass-chip/)
  })

  it('in-bubble light buttons share one height and min width tier', () => {
    const css = strip(read('src/styles/studio/studio-im-transcript.css'))
    const tier = css.match(
      /\.studio-bubble-page-link,\s*\.studio-im-transcript \.studio-im-chat-process\s*\{[^}]*\}/,
    )?.[0]
    assert.ok(tier, 'page link and process entry must share one rule')
    assert.match(tier, /height:\s*var\(--glass-h-ghost\)/)
    assert.match(tier, /min-width:\s*var\(--glass-ghost-min-width\)/)
    assert.match(tier, /border-radius:\s*var\(--glass-radius-pill\)/)
  })

  it('composer base is the glass composer with an accent focus ring', () => {
    const css = strip(read('src/components/composer/voice-first-composer.css'))
    const base = css.match(/\.voice-first-composer-box\s*\{[^}]*\}/)?.[0] ?? ''
    assert.match(base, /--glass-composer-bg/)
    assert.match(base, /--glass-composer-border/)
    assert.match(css, /voice-first-composer-box:focus-within[^{]*\{[^}]*--glass-accent-soft/)
  })

  it('empty chat state keeps the primary entry and offers glass quick starts', () => {
    const work = read('src/views/studio/view/useStudioIdeaWork.tsx')
    assert.match(work, /data-testid="create-inspire-open"/)
    assert.match(work, /className="glass-primary"/)
    assert.match(work, /<StudioChatQuickStarts/)
    assert.match(work, /resolveCreateImQuickStarts\(ideaScopeCategoryChips\)/)
    const comp = read('src/views/studio/StudioChatQuickStarts.tsx')
    assert.match(comp, /className="glass-chip"/)
    assert.match(read('src/styles/studio.css'), /studio-chat-empty\.css/)
  })

  it('quick starts only name categories that exist in the guide, labels come from the table', () => {
    const table = categoriesForGuide()
    const chips = table.map((c) => ({ id: `cat:${c.id}`, label: c.titleZh }))
    for (const id of CREATE_IM_QUICK_START_CATEGORY_IDS) {
      assert.ok(table.some((c) => c.id === id), `${id} missing from the category table`)
    }
    const picked = resolveCreateImQuickStarts(chips)
    assert.equal(picked.length, CREATE_IM_QUICK_START_CATEGORY_IDS.length)
    assert.ok(picked.length >= 3 && picked.length <= 4)
    assert.deepEqual(
      picked.map((p) => p.label),
      ['工具', '生活', '家居', '学习'],
    )
    // 表里没有的方向不显示，也不顶替成别的。
    assert.deepEqual(resolveCreateImQuickStarts([]), [])
  })
})
