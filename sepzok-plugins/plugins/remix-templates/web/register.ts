import { APP_ICON_PAINT_PRESETS } from '../../../src/lib/appIcons/paintPresets.ts'
import { registerRemixCatalog } from '../../../src/lib/createGuide/remixCatalog.ts'
import { iconDesigns } from './iconDesigns.ts'
import { templates } from './catalog.ts'

const sheets = {
  'zh-CN': new URL('./icons/words-zh-CN.webp', import.meta.url).href,
  en: new URL('./icons/words-en.webp', import.meta.url).href,
}

function iconDesign(replayId: string) {
  const slot = iconDesigns.findIndex(([id]) => id === replayId)
  if (slot === -1) throw new Error(`Missing template icon: ${replayId}`)
  const [, hue, mixed] = iconDesigns[slot]
  const iconPaint = APP_ICON_PAINT_PRESETS.find(({ id }) => id === hue)
  if (!iconPaint) throw new Error(`Missing template icon preset: ${replayId}`)
  return {
    iconPaint,
    wordmark: { sheets, slot, mixed },
  }
}

export function registerRemixTemplates(): void {
  registerRemixCatalog(
    templates.map((card) => ({
      ...card,
      ...iconDesign(card.replayId),
      iconUrl: new URL(`./icons/${card.replayId}.svg`, import.meta.url).href,
      shot: (locale) => new URL(`./shots/${card.replayId}-${locale}.jpg`, import.meta.url).href,
    })),
    async (id, locale) => {
      const { authoredReplay } = await import('./replay.ts')
      return authoredReplay(id, locale)
    },
  )
}
