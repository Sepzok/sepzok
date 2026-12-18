import type { MutationPlan } from '../libraryAssistant/mutations.ts'
import type { SettingsPage } from '../settingsNav.ts'

export type HostAppSummary = {
  id: string
  name: string
  description: string
}

export type HostNavigateTarget =
  | { kind: 'home' }
  | { kind: 'manageApps' }
  | { kind: 'discover' }
  | { kind: 'settings'; settingsPage?: SettingsPage }
  | {
      kind: 'create'
      seedDraft?: string
      fromHomeChat?: boolean
      /** 用户还没定要做什么。创作台按原话直接出想法卡。 */
      ideaHandoff?: boolean
    }

export type HostAssistantActions = {
  /** 使用应用（运行视图）。 */
  openApp: (appId: string) => void
  /**
   * 修改应用：进入该应用的创作修改对话。
   * seedDraft 有值时进入后自动发送。
   */
  editApp: (appId: string, seedDraft?: string) => void
  /** 整理首页：打开整理对话，并把 ask 作为第一句发出。 */
  organizeApps: (ask: string) => void
  navigate: (target: HostNavigateTarget) => void
  listApps: () => HostAppSummary[]
  proposeAppMutations: (plan: MutationPlan) => void
}

let registered: HostAssistantActions | null = null

export function registerHostAssistantActions(actions: HostAssistantActions): void {
  registered = actions
}

export function clearHostAssistantActions(): void {
  registered = null
}

export function getHostAssistantActions(): HostAssistantActions | null {
  return registered
}

export function resetHostAssistantActionsForTests(): void {
  registered = null
}