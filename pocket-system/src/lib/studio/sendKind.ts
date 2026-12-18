/** Which Studio send path to take. Capture/annotate must stay on `agent`. */

export type StudioSendKind = 'ask' | 'agent'

export function studioSendKind(opts: {
  /** Annotated screenshot — always a new modify with attachments. */
  asModify?: boolean
  awaitingAsk?: boolean
}): StudioSendKind {
  if (opts.asModify) return 'agent'
  if (opts.awaitingAsk) return 'ask'
  return 'agent'
}
