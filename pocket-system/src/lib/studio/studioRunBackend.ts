/**
 * One pick of native vs web Studio loop for a run. Call resolveStudioRunBackend()
 * once in useStudioAgentRun; pass the object through agentRun opts instead of
 * re-probing isStudioAgentNativeAvailable() at every branch.
 */
import {
  abortStudioAgentNative,
  followStudioAgentNative,
  injectStudioAgentLive,
  isStudioAgentNativeAvailable,
  resumeStudioAgentAsk,
  studioAgentPreviewReload,
  studioAgentStatus,
  subscribeStudioAgentNative,
  type StudioAgentNativeStatus,
} from '../studioAgentNative.ts'

export type StudioRunBackend = {
  kind: 'native' | 'web'
  available: boolean
  status: (runId: string) => StudioAgentNativeStatus | null
  abort: (runId: string) => void
  resumeAsk: (runId: string, answer: string) => void
  injectLive: (runId: string, text: string) => void
  previewReload: (appId: string, entry?: string) => void
  subscribe: (runId: string, afterSeq?: number) => ReturnType<typeof subscribeStudioAgentNative>
  follow: typeof followStudioAgentNative
}

const webBackend: StudioRunBackend = {
  kind: 'web',
  available: false,
  status: () => null,
  abort: () => {},
  resumeAsk: () => {},
  injectLive: () => {},
  previewReload: () => {},
  subscribe: () => ({
    events: [],
    seq: 0,
    stop: () => {},
  }) as ReturnType<typeof subscribeStudioAgentNative>,
  follow: async () => {
    throw new Error('web Studio backend has no native follow')
  },
}

function nativeBackend(): StudioRunBackend {
  return {
    kind: 'native',
    available: true,
    status: studioAgentStatus,
    abort: abortStudioAgentNative,
    resumeAsk: resumeStudioAgentAsk,
    injectLive: injectStudioAgentLive,
    previewReload: studioAgentPreviewReload,
    subscribe: subscribeStudioAgentNative,
    follow: followStudioAgentNative,
  }
}

/** Pick once per Studio run (or session). */
export function resolveStudioRunBackend(): StudioRunBackend {
  return isStudioAgentNativeAvailable() ? nativeBackend() : webBackend
}
