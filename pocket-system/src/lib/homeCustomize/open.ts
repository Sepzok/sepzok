import type { MutationPlan } from '../libraryAssistant/mutations.ts'
import { enterHomeManage } from '../library/homeManage.ts'
import { isHomeCustomizeAvailable } from './available.ts'
import { requestHomeCustomize } from './session.ts'

/**
 * Open the home customization conversation on the home surface. The ask is the
 * first message; a plan opens straight on the plan. One entry for the home-chat
 * shortcut and for the tools that propose changes.
 */
export function openHomeCustomizeConversation(req: {
  ask?: string
  plan?: MutationPlan
}): void {
  if (!isHomeCustomizeAvailable()) {
    throw new Error('当前版本没有首页定制对话')
  }
  requestHomeCustomize({ surface: 'home', ...req })
  enterHomeManage()
}
