import { sidecarClassifyEnum, type SidecarClassifyComplete } from './sidecarClassify.ts'

export const BUSY_BARGE_KINDS = ['supplement', 'redirect', 'hard_fork'] as const
export type BusyBargeKind = (typeof BUSY_BARGE_KINDS)[number]

/** Stable system prefix. The draft belongs in the user turn. */
export const BUSY_BARGE_SYSTEM =
  'Classify a mid-run user message. Reply JSON {"kind":"supplement"} or {"kind":"redirect"} or {"kind":"hard_fork"} only. supplement = extra detail for the current work. redirect = change direction. hard_fork = stop and confirm a split.'

export async function classifyBusyBarge(opts: {
  draft: string
  currentTools?: string[]
  complete?: SidecarClassifyComplete
  signal?: AbortSignal
  createSessionAppId?: string
}): Promise<BusyBargeKind> {
  const tools = (opts.currentTools ?? []).join(',')
  return sidecarClassifyEnum({
    system: BUSY_BARGE_SYSTEM,
    user: `tools=${tools}\nmessage=${opts.draft.trim()}`,
    allowed: BUSY_BARGE_KINDS,
    fallback: 'supplement',
    key: 'kind',
    complete: opts.complete,
    signal: opts.signal,
    createSessionAppId: opts.createSessionAppId,
  })
}
