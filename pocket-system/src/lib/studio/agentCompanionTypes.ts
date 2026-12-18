export type CompanionPagePresentation = 'modal' | 'inline' | 'fullscreen'

export type CompanionPageDef = {
  id: string
  title: string
  /** Opaque payload for the host SPA page renderer. */
  body?: unknown
  /**
   * Mobile create defaults to modal; desktop project may use inline.
   * Missing → chrome picks from host (mobile modal / desktop inline).
   */
  presentation?: CompanionPagePresentation
}

export type QuickCommandDef = {
  id: string
  label: string
  /** Prompt / action text submitted after confirm. Empty = UI-only open stage. */
  prompt?: string
  opensStage?: string
  /** Stable product test id (e.g. create-open-idea). */
  testId?: string
  /** Prefer bubble under last assistant reply, or foot when a page covers chat. */
  placement?: 'bubble' | 'foot'
  /**
   * Which level of the host's two-level switcher this command belongs to.
   * `tab` (default): the top-level places. `step`: the sections inside one
   * place. `head-action`: a standalone action on the sheet head, beside the
   * places (not a step of the work). The host mounts one strip per level; a
   * strip of another level never shows it.
   */
  tier?: 'tab' | 'step' | 'head-action'
}

export type AgentCompanionStage = {
  id: string
  pageId: string
  commandIds: string[]
  /**
   * Package that owns this stage's command contribution.
   * enter replaces only this owner's ids. Missing → the stage id.
   */
  ownerId?: string
  /**
   * `peer`: the host sheet renders this stage's page inline as one of its
   * faces, so `enter` must not stack a modal page on top. Missing → the page
   * opens through companion-page.
   */
  face?: 'peer'
}

type Listener = () => void

export type CompanionPageApi = {
  register(page: CompanionPageDef): void
  unregister(id: string): void
  open(id: string): void
  close(): void
  getOpen(): CompanionPageDef | null
  /** True when the open page should cover chat as a modal sheet. */
  isModalOpen(): boolean
  subscribe: (fn: Listener) => () => void
}

export type QuickCommandsApi = {
  register(cmd: QuickCommandDef): void
  unregister(id: string): void
  /**
   * Replace the anonymous owner's contribution.
   * Other owners stay. Packages use contribute / withdraw.
   */
  setVisible(ids: readonly string[]): void
  /** Replace one owner's command ids. Does not clear other owners. */
  contribute(owner: string, ids: readonly string[]): void
  /** Drop one owner's commands. Other owners stay. */
  withdraw(owner: string): void
  listVisible(): QuickCommandDef[]
  subscribe: (fn: Listener) => () => void
}

export type AgentCompanionApi = {
  registerStage(stage: AgentCompanionStage): void
  unregisterStage(id: string): void
  enter(stageId: string): void
  leave(): void
  getActiveStageId(): string | null
  getStage(id: string): AgentCompanionStage | null
  subscribe: (fn: Listener) => () => void
}