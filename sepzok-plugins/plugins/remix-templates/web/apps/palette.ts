import type { Page, T } from '../base.ts'
import { markup } from './palette/markup.ts'
import { style } from './palette/style.ts'
import { colors } from './palette/colors.ts'
import { library } from './palette/library.ts'
import { controls } from './palette/controls.ts'
import { sharing } from './palette/sharing.ts'
import { contrast } from './palette/contrast.ts'
import { photo } from './palette/photo.ts'
import { scenes } from './palette/scenes.ts'
import { layouts } from './palette/layouts.ts'
import { preview } from './palette/preview.ts'
import { prints } from './palette/prints.ts'

export function palette(t: T): Page {
  return {
    html: markup(t),
    css: style(t),
    js: [
      colors(t),
      library(t),
      controls(t),
      sharing(t),
      contrast(t),
      photo(t),
      scenes(t),
      layouts(t),
      preview(t),
      prints,
      `restore()
syncPicker()
showPanel('preview')
if (!memoryOK) say('${t('无法读取收藏，仍可调色和导出', 'Cannot read library. Editing and export are still available.')}')`,
    ].join('\n'),
    test: `pocketTest.expectVisible('#example')
pocketTest.click('#export')
pocketTest.expectText('#heading', '${t('导出配色', 'Export palette')}')
pocketTest.click('#close')
pocketTest.expectVisible('#sceneName')`,
  }
}
