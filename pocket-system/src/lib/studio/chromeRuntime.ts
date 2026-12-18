import type { RuntimeFieldContext } from '../capability/runtimeFieldContext.ts'
import { loadStudioChromeId } from './chrome.ts'

export function readActiveStudioChromeId(_ctx: RuntimeFieldContext): string {
  return loadStudioChromeId()
}
