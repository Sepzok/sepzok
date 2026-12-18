/**
 * Session actions the host loop invokes. The capability package binds one
 * implementation per session host. The host does not name a package.
 */
import type { StudioPluginHost } from './studioPluginHost.ts'
export type StartIdeaOpts = {
  autoMake?: boolean
  adoptSeed?: boolean
  previewOnly?: boolean
}

export type ConfirmPlanOpts = {
  ideaContent?: string
  resume?: boolean
  adoptIdea?: boolean
  hostMake?: boolean
  skipConfirmTranscript?: boolean
}

export type SessionActions = {
  startIdea: (
    label: string,
    typedDraft?: string,
    opts?: StartIdeaOpts,
  ) => void
  abortIdea: () => void
  confirmPlan: (opts?: ConfirmPlanOpts) => boolean
  /** Pin / make-follow-up always host-makes. */
  confirmHostMake: () => boolean
}

const actionsByHost = new WeakMap<StudioPluginHost, SessionActions>()

export function bindSessionActions(
  host: StudioPluginHost,
  next: SessionActions | null,
): void {
  if (next) actionsByHost.set(host, next)
  else actionsByHost.delete(host)
}

export function requireSessionActions(host: StudioPluginHost): SessionActions {
  const actions = actionsByHost.get(host)
  if (!actions) throw new Error('创作会话动作还没挂上')
  return actions
}
