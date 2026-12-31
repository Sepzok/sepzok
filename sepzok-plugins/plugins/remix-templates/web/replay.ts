import type { CreateReplayFixture } from '../../../src/lib/studio/createReplayTypes.ts'
import { authored, designs } from './collection.ts'
import { baseCss, baseJs, type T } from './base.ts'
import { pages } from './pages.ts'

// These are directly authored build steps. No recorded provider exchange or usage.
export function authoredReplay(id: string, locale: 'zh-CN' | 'en'): CreateReplayFixture {
  const index = authored.findIndex((row) => row.replayId === id)
  if (index < 0) throw new Error(locale === 'en' ? 'Template unavailable' : '模板暂不可用')
  const [slug, glyph, background, zh, en, , , a, b, c, d] = designs[index]
  const t: T = (z, e) => (locale === 'en' ? e : z)
  const name = t(zh, en)
  const icon = { id: glyph, background, color: '#ffffff' }
  const prompt = t(authored[index].promptZh, authored[index].promptEn)
  const description = t(authored[index].summaryZh, authored[index].summaryEn)
  const plan = [t(a, c), t(b, d)]
  const page = pages[slug](t)
  const paper =
    '#' +
    background
      .slice(1)
      .match(/../g)!
      .map((hex) => Math.round(255 * 0.92 + parseInt(hex, 16) * 0.08).toString(16))
      .join('')
  const standalone = slug === 'palette'
  const body = standalone ? page.html : `<main>
<header><h1>${name}</h1><svg aria-hidden="true" viewBox="0 0 40 14" fill="currentColor"><circle cx="7" cy="7" r="7"/><circle cx="20" cy="7" r="7" opacity=".55"/><circle cx="33" cy="7" r="7" opacity=".22"/></svg></header>
<div id="notice" role="status"></div>
${page.html}
</main>`
  const files = {
    'index.html': `<!doctype html>
<html lang="${locale}"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>${name}</title><link rel="stylesheet" href="./styles.css"></head>
<body>${body}<script src="./main.js"></script></body></html>`,
    'styles.css': `:root{--accent:${background};--paper:${paper}}\n${standalone ? '' : baseCss}\n${page.css ?? ''}`,
    'main.js': `// ${t('页面结构见 index.html，配色见 styles.css 顶部。', 'Markup: index.html. Theme: top of styles.css.')}
 // ${t('保留存储键和已保存的字段，新增字段要兼容旧记录。', 'Keep the storage key and read older records when adding fields.')}
'use strict';\n(() => {\nconst key='${id}.v1'\n${standalone ? '' : baseJs}\n// ${name} · ${t('功能与参数', 'Behavior and settings')}\n${page.js}\n})()`,
    'tests/ui.js': 'pocketTest.run(function () {\n' + page.test + '\n})',
  }
  return {
    // StudioCreateReplayLab reserves promo-* for app-bound product documents.
    // The catalog key stays separate from the native document id, as on resume.
    id: 'promo-' + id,
    entry: 'empty-brief',
    brief: { prompt, form: 'app', surface: 'light' },
    noTools: {
      intent: { id: 'brief' },
      ideas: [{ title: name, goal: prompt }],
      brief: { recap: prompt, followUps: [], minutes: 1 },
    },
    plan: {
      completions: [{ tools: [{ name: 'update_create_plan', arguments: { name, icon, description, plan } }] }],
    },
    layout: {
      completions: [
        {
          tools: [
            ...Object.keys(files)
              .slice(0, 3)
              .map((path) => ({ name: 'read_file', arguments: { path } })),
            ...Object.entries(files).map(([path, contents]) => ({
              name: 'write_file',
              path,
              contents,
            })),
            {
              name: 'set_meta',
              arguments: {
                colorScheme: 'light',
                themeColor: standalone ? '#ffffff' : paper,
                ...(slug === 'draw' || slug === 'palette' ? {
                  requestedCapabilities: [{
                    connectionId: 'sepzok-files',
                    capabilities: ['files_save'],
                    optional: true,
                    description: slug === 'palette'
                      ? t('保存配色卡、渐变和场景图片', 'Save palette cards, gradients and layouts as PNG files')
                      : t('保存画好的图片', 'Save your drawing as a PNG'),
                  }],
                } : {}),
              },
            },
            {
              name: 'update_create_plan',
              arguments: {
                name,
                icon,
                items: plan.map((label, i) => ({ id: 'i' + (i + 1), label, status: 'done' })),
              },
            },
            { name: 'check_preview' },
            { name: 'run_tests', arguments: { suite: 'ui' } },
            { name: 'finish' },
          ],
        },
      ],
    },
    layoutIterate: { completions: [] },
    fill: { completions: [] },
    fillIterate: { completions: [] },
  }
}
