import type { SettingsPage } from '../../lib/settingsNav'
import type { StudioWorkbenchFeatures } from './pieces/features.ts'
import type { StudioAgentHost, StudioAgentRun } from './useStudioAgentRun.ts'
import type { StudioIntent } from '../../lib/studioPanel'
import type { ApiSettings, PocketApp } from '../../types'
import type { StudioLeaveResult } from '../../lib/studio/leave'
import type { PickedImage } from '../../lib/pickImageFiles.ts'

export interface StudioViewProps {
  app: PocketApp
  settings: ApiSettings
  onAppChange: (app: PocketApp) => void
  onBack: () => void | Promise<StudioLeaveResult>
  onGoSettings: (page?: SettingsPage) => void
  /** Linked setup scanned a transfer join code — open nearby receive. */
  onOpenNearbyReceive?: (joinText: string) => void
  onOpenDraw?: () => void
  /** Parked completion bubble: open the finished app. */
  onUseApp?: (appId: string) => void
  /** After listPreview set/clear / launcher reveal so the home list refreshes. */
  onAppsRefresh?: (opts?: { urgent?: boolean }) => void | Promise<void>
  /** True until first user send writes the blank create into IndexedDB. */
  pendingCreate?: boolean
  /** Studio was opened from the running app (back should say 返回, not 去使用). */
  openedFromRun?: boolean
  /** Fired immediately before the first putApp for a pending create. */
  onPendingCreateCommitStart?: (app: PocketApp) => void
  onPendingCreateCommitted?: (app: PocketApp) => void
  /** Prefill composer (e.g. system-share → host compose). */
  initialDraft?: string
  /** Seeded prompt will auto-send (做同款 / share). */
  autoSubmit?: boolean
  /** Home idea handoff: paint the seed and post an idea card on the conversation. */
  initialIdeaHandoff?: boolean
  /** Prefill composer images (e.g. light-app screenshot → Studio). */
  initialImages?: PickedImage[]
  /** Open conversation dock on mount (e.g. RunView → 修改). */
  initialOpenChat?: boolean
  initialIntent?: StudioIntent
  /** False when the session is parked behind another host view. */
  sessionActive?: boolean
  /** Newbie create-guide phase (Studio steps only). */
  createGuidePhase?:
    | 'pickExample'
    | 'awaitSend'
    | 'awaitBuild'
    | 'suggestModify'
    | null
  /** Guide chip path: install official template and skip first generate. */
  onCreateGuideInstallExample?: (exampleId: string) => void
  onCreateGuideSent?: () => void
  onCreateGuideBuildDone?: () => void
  onCreateGuideSkip?: () => void
  onCreateGuideModifyNext?: () => void
  /** Start another blank create with this prompt (auto-submit, do not fill composer). */
  onForkCreate?: (opts: { seedDraft: string }) => void
  workbench?: StudioWorkbenchFeatures
  useRun?: (
    host: Omit<StudioAgentHost, 'surface' | 'resolveAgentSettings'>,
  ) => StudioAgentRun
}

