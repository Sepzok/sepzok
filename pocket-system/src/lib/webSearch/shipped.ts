import { capabilityOn } from '../capability/query.ts'

export const WEB_SEARCH_NOT_SHIPPED = '当前安装包未包含联网搜索'

export function webSearchCapabilityOn(): boolean {
  return capabilityOn('web.search')
}