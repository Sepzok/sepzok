import { createRequire } from 'node:module'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { iconDesigns } from '../web/iconDesigns.ts'
import { APP_ICON_PAINT_PRESETS } from '../../../src/lib/appIcons/paintPresets.ts'

const { chromium } = createRequire(join(process.cwd(), 'e2e/package.json'))('playwright')
const browser = await chromium.launch({ channel: 'chrome', args: ['--disable-gpu'] })
const dir = mkdtempSync(join(tmpdir(), 'wordmark-'))
try {
  const colors = iconDesigns.map(([id, hue]) => {
    const color = APP_ICON_PAINT_PRESETS.find(p => p.id === hue)
    if (!color) throw new Error('Unknown palette for ' + id)
    return color.background
  })
  if (colors.length !== 24) throw new Error('Update the sheet dimensions for the new template count')
  const page = await browser.newPage({ viewport: { width: 1536, height: 1152 } })
  await page.setContent('<style>body{margin:0;display:grid;grid-template-columns:repeat(8,192px)} div{width:188px;height:188px;padding:2px}</style>')
  await page.addScriptTag({ path: fileURLToPath(new URL('./wordmarks.js', import.meta.url)) })
  for (const lang of ['zh-CN', 'en']) {
    await page.evaluate(async ({ colors, lang }) => {
      const items = Array.from({ length: 48 }, (_, slot) => {
        const index = slot % 24
        const el = document.createElement('div')
        el.innerHTML = wordmark(index, lang, colors[index], slot >= 24)
        return el
      })
      document.body.replaceChildren(...items)
      await document.fonts.ready
      items.forEach((el, slot) => fitMark(el, slot % 24, slot >= 24))
    }, { colors, lang })
    const png = join(dir, lang + '.png')
    await page.screenshot({ path: png, omitBackground: true })
    execFileSync('cwebp', ['-quiet', '-lossless', '-z', '9', png, '-o',
      fileURLToPath(new URL('../web/icons/words-' + lang + '.webp', import.meta.url))])
  }
} finally {
  await browser.close()
  rmSync(dir, { recursive: true, force: true })
}
