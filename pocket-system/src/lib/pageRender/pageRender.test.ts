import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { EMPTY_STARTER_ATTR } from '../studio/emptyStarter.ts'
import {
  BUILTIN_PAGE_THEME,
  formatFillHint,
  materializePageFiles,
  parsePageTheme,
  renderPageMarkdown,
  serializePageData,
  serializePageTheme,
} from './index.ts'

describe('pageRender', () => {
  it('renders markdown slides with host chrome', () => {
    const html = renderPageMarkdown(
      '# 小满\n\n周六下午\n\n---\n\n# 感谢\n\n- **春卷**：鲜虾',
      { ...BUILTIN_PAGE_THEME, format: { kind: 'md' } },
    )
    assert.match(html, /<!doctype html>/)
    assert.match(html, /小满/)
    assert.equal(html.split('class="slide"').length - 1, 2)
    assert.match(html, /<strong>春卷<\/strong>/)
    assert.doesNotMatch(html, /<script/)
  })

  it('rejects theme css that can leave the page', () => {
    assert.throws(
      () => parsePageTheme(JSON.stringify({
        name: 'x',
        css: '@import url(https://evil.example/x.css)',
        tokens: { bg: '#fff', ink: '#111' },
        format: { kind: 'poster' },
      })),
      /@import/,
    )
    assert.throws(
      () => parsePageTheme(JSON.stringify({
        name: 'x',
        css: 'body{background:url(https://evil.example/a.png)}',
        tokens: { bg: '#fff', ink: '#111' },
        format: { kind: 'poster' },
      })),
      /url/,
    )
    assert.throws(
      () => parsePageTheme(JSON.stringify({
        name: 'x',
        css: '</style><img src=x onerror=alert(1)>',
        tokens: { bg: '#fff', ink: '#111' },
        format: { kind: 'poster' },
      })),
      /< >|<\/style/,
    )
    assert.throws(
      () => parsePageTheme(JSON.stringify({
        name: 'x',
        css: '',
        tokens: { bg: '#fff', ink: '#111', font: 'x}</style><img src=x>' },
        format: { kind: 'poster' },
      })),
      /font/,
    )
  })

  it('keeps old themes without format as md, but publish requires a real kind', () => {
    const old = parsePageTheme(JSON.stringify({
      name: '旧',
      css: '',
      tokens: { bg: '#fff', ink: '#111' },
    }))
    assert.equal(old.format.kind, 'md')
    assert.throws(
      () => parsePageTheme(JSON.stringify({
        name: '坏',
        css: '',
        tokens: { bg: '#fff', ink: '#111' },
      }), { requireFormat: true }),
      /缺少 format/,
    )
    assert.throws(
      () => parsePageTheme(JSON.stringify({
        name: '坏',
        css: '',
        tokens: { bg: '#fff', ink: '#111' },
        format: { kind: 'html' },
      })),
      /format\.kind/,
    )
    assert.throws(
      () => parsePageTheme(JSON.stringify({
        name: '坏',
        css: '',
        tokens: { bg: '#fff', ink: '#111' },
        format: { kind: 'poster', slots: [{ id: 'price' }] },
      })),
      /slots/,
    )
    assert.throws(
      () => parsePageTheme(JSON.stringify({
        name: '坏',
        css: '',
        tokens: { bg: '#fff', ink: '#111' },
        format: { kind: 'poster', slots: [{ id: 'kicker' }] },
      })),
      /title/,
    )
  })

  it('materializes poster data and keeps legacy markdown', () => {
    const legacy = { 'index.html': '<h1>旧</h1>' }
    assert.equal(materializePageFiles(legacy)['index.html'], '<h1>旧</h1>')

    const mdFiles = {
      'index.md': '# 小满\n\n一句',
      'page.theme.json': serializePageTheme({
        ...BUILTIN_PAGE_THEME,
        format: { kind: 'md' },
      }),
      'index.html': '<main data-pocket-empty-starter="1"><h1>旧</h1></main>',
    }
    materializePageFiles(mdFiles, { emptyStarter: true })
    assert.match(mdFiles['index.html'], /小满/)
    assert.match(mdFiles['index.html'], new RegExp(EMPTY_STARTER_ATTR))

    const poster = {
      'page.data.json': serializePageData({
        title: '小满',
        kicker: '周六下午',
        lines: ['城市中心路'],
      }),
      'page.theme.json': serializePageTheme(BUILTIN_PAGE_THEME),
      'index.html': '',
    }
    materializePageFiles(poster, { emptyStarter: true })
    assert.match(poster['index.html'], /小满/)
    assert.match(poster['index.html'], /周六下午/)
    assert.match(poster['index.html'], new RegExp(EMPTY_STARTER_ATTR))

    assert.throws(
      () => materializePageFiles({
        'page.data.json': '{}',
        'page.theme.json': serializePageTheme(BUILTIN_PAGE_THEME),
      }),
      /title/,
    )

    assert.throws(
      () => materializePageFiles({
        'index.md': '# 仍认 md\n\n一句',
        'page.data.json': serializePageData({ title: '不该用' }),
        'page.theme.json': serializePageTheme({
          ...BUILTIN_PAGE_THEME,
          format: { kind: 'md' },
        }),
      }),
      /只写 index\.md/,
    )
    const slides = {
      'page.data.json': serializePageData({
        slides: [
          { title: '封面', body: '春日' },
          { title: '菜', items: ['春卷'] },
        ],
      }),
      'page.theme.json': serializePageTheme({
        ...BUILTIN_PAGE_THEME,
        format: { kind: 'slides' },
      }),
    }
    materializePageFiles(slides)
    assert.equal(slides['index.html'].split('class="slide"').length - 1, 2)
    assert.match(slides['index.html'], /春卷/)
    assert.match(formatFillHint({ kind: 'poster' }), /"title":"店名"/)
    assert.match(formatFillHint({ kind: 'slides' }), /"slides":\[/)
    assert.doesNotMatch(formatFillHint({ kind: 'slides' }), /kicker/)
    assert.match(formatFillHint({ kind: 'md' }), /index\.md/)
    assert.match(formatFillHint({ kind: 'md' }, 'en'), /Write only index\.md/)
    assert.doesNotMatch(formatFillHint({ kind: 'md' }, 'en'), /只写/)
    assert.match(formatFillHint({ kind: 'poster' }, 'en'), /Shop name/)
    assert.doesNotMatch(formatFillHint({ kind: 'poster' }, 'en'), /店名/)
  })
})
