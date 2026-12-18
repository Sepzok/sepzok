/**
 * Studio modify panel surface machine.
 * UI aliases: chat → expanded, hud → compact, stowed → modify button only.
 * Keep these string values for restore/session semantics and existing tests.
 */

export type StudioPanel = 'chat' | 'hud' | 'stowed'
export type RestorePanel = 'chat' | 'hud'

/** Expanded conversational dock (alias of panel === 'chat'). */
export type StudioPanelMode = 'expanded' | 'compact' | 'stowed'

export interface StudioPanelState {
  panel: StudioPanel
  /** Which surface to reopen after stow; meaningful when panel === 'stowed'. */
  restorePanel: RestorePanel
}

export type StudioIntent = 'new' | 'draft' | 'edit'

/** New / draft / edit all start in the create dialog — no HUD/chat flash. */
export function resolveStudioOpenChat(
  intent: StudioIntent,
  explicit?: boolean,
): boolean {
  if (explicit != null) return explicit
  return intent === 'new' || intent === 'draft' || intent === 'edit'
}

/**
 * Any non-empty seedDraft handed to Studio auto-submits by default after
 * navigation instead of sitting in the composer waiting for a manual tap.
 * Only explicit `autoSubmit: false` or `ideaHandoff: true` (which runs its own
 * idea-card handoff from `initialDraft`) opts out.
 */
export function resolveStudioAutoSubmit(opts: {
  seedDraft?: string
  autoSubmit?: boolean
  ideaHandoff?: boolean
}): boolean {
  const seed = opts.seedDraft?.trim() ?? ''
  if (!seed) return false
  if (opts.ideaHandoff === true) return false
  return opts.autoSubmit !== false
}

export function initialStudioPanelState(
  hasMessages: boolean,
  opts?: { openChat?: boolean; simpleMode?: boolean; intent?: StudioIntent },
): StudioPanelState {
  const restorePanel: RestorePanel = opts?.simpleMode ? 'hud' : 'chat'
  const intent = opts?.intent
  // Create dialog owns first paint for new / draft / edit.
  if (intent === 'new' || intent === 'draft' || intent === 'edit') {
    return { panel: 'stowed', restorePanel }
  }
  const openConversation = Boolean(opts?.openChat)
  if (!hasMessages) {
    return { panel: 'stowed', restorePanel }
  }
  if (opts?.simpleMode) {
    if (openConversation) {
      return { panel: 'hud', restorePanel: 'hud' }
    }
    return { panel: 'stowed', restorePanel: 'hud' }
  }
  if (openConversation) {
    return { panel: 'chat', restorePanel: 'chat' }
  }
  return { panel: 'stowed', restorePanel: 'chat' }
}

/**
 * Studio always uses the create sheet (顶栏 + foot). Side rail chrome is
 * retired; library / run 「改一改」opens the same sheet head.
 */
export function shouldShowCreateSheet(opts: {
  hasMessages: boolean
  busy: boolean
  createGuidePhase?: string | null
  intent?: StudioIntent | null
  /** @deprecated Ignored — create sheet is the only Studio chrome. */
  pendingCreate?: boolean
  /** Host brief session — keep the sheet even if a later send would set busy. */
  createBriefActive?: boolean
}): boolean {
  void opts.hasMessages
  void opts.busy
  void opts.createGuidePhase
  void opts.intent
  void opts.pendingCreate
  void opts.createBriefActive
  return true
}

/** Empty create now seeds an assistant category ask — no picker card. */
export function shouldShowEmptyCreatePicker(_opts?: {
  showCreateSheet?: boolean
  awaitingUser?: boolean
  createBriefActive?: boolean
  hasMessages?: boolean
}): boolean {
  return false
}

/** Conversational dialog → read-only HUD (not into the modify button). */
export function shrinkToHud(state: StudioPanelState): StudioPanelState {
  if (state.panel !== 'chat') return state
  return { panel: 'hud', restorePanel: state.restorePanel }
}

/** Current surface → stowed; remember which surface to restore. */
export function stowPanel(state: StudioPanelState): StudioPanelState {
  if (state.panel === 'stowed') return state
  return {
    panel: 'stowed',
    restorePanel: state.panel === 'chat' ? 'chat' : 'hud',
  }
}

/**
 * From modify button: reopen a surface.
 * While busy, restore the surface remembered at stow; otherwise always open chat.
 * In simpleMode or awaitingUser, always reopen the compact HUD (no expanded chat / scrim).
 */
export function restoreFromModify(
  state: StudioPanelState,
  busy: boolean,
  opts?: { simpleMode?: boolean; awaitingUser?: boolean },
): StudioPanelState {
  if (state.panel !== 'stowed') return state
  if (opts?.simpleMode || opts?.awaitingUser) {
    return { panel: 'hud', restorePanel: 'hud' }
  }
  const panel = busy ? state.restorePanel : 'chat'
  return { panel, restorePanel: state.restorePanel }
}

/** Force open unified simple HUD (status + simplified transcript). */
export function openSimpleHud(_state: StudioPanelState): StudioPanelState {
  return { panel: 'hud', restorePanel: 'hud' }
}

/**
 * Open compact HUD for ask_user / pending feedback.
 * Avoids expanded technical chat + full-body scrim so preview stays usable.
 */
export function openAskHud(_state: StudioPanelState): StudioPanelState {
  return { panel: 'hud', restorePanel: 'hud' }
}

/** Read-only HUD → conversational dialog. */
export function expandHudToChat(state: StudioPanelState): StudioPanelState {
  if (state.panel !== 'hud') return state
  return { panel: 'chat', restorePanel: state.restorePanel }
}

/** Force open conversational dialog (e.g. after 新对话). */
export function openChat(state: StudioPanelState): StudioPanelState {
  return { panel: 'chat', restorePanel: state.restorePanel }
}
