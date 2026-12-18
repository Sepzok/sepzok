import { CREATE_GUIDE_L1_CATEGORIES } from '../createGuide/directionTaxonomy/guideL1Index.generated.ts'
import { canonicalDomainId, leftoverShelfLabel } from '../createGuide/taxonomyCore.ts'
import { getLocale } from '../i18n/runtime.ts'

/** Short domain chip / row label for Library official shelves. */
export function domainLabel(domain: string): string {
  const locale = getLocale()
  const zh = locale === 'zh-CN'
  if (domain === 'example') return zh ? '示例' : 'Example'
  if (domain === 'platform') return zh ? '平台' : 'Platform'
  if (domain === 'ai') return 'AI'
  if (domain === 'slm') return zh ? '本机短答' : 'On-device'
  if (domain === 'speech') return zh ? '语音' : 'Speech'
  if (domain === 'notify') return zh ? '提醒' : 'Alerts'
  if (domain === 'share') return zh ? '分享' : 'Share'
  if (domain === 'device') return zh ? '界面' : 'Display'
  if (domain === 'host') return zh ? '能力' : 'Capabilities'
  if (domain === 'network') return zh ? '局域网' : 'LAN'
  if (domain === 'home') return zh ? '布局' : 'Layout'
  if (domain === 'skin') return zh ? '外观' : 'Look'
  if (domain === 'scene') return zh ? '场景' : 'Scene'
  const leftover = leftoverShelfLabel(domain)
  if (leftover) return zh ? leftover.zh : leftover.en
  const id = canonicalDomainId(domain)
  const cat = CREATE_GUIDE_L1_CATEGORIES.find((c) => c.id === id)
  if (cat) return zh ? cat.titleZh : cat.titleEn
  return domain
}
