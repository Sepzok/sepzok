import { useSyncExternalStore } from 'react'
import {
  getAgentLlmLiveKind,
  getAgentLlmLivePreview,
  subscribeAgentLlmLivePreview,
} from '../../lib/agent/llmLivePreview.ts'

/** Leaf-only: do not call this from StudioView / App. */
export function useStudioLlmLive(): {
  liveLine: string
  liveKind: string
} {
  const liveLine = useSyncExternalStore(
    subscribeAgentLlmLivePreview,
    getAgentLlmLivePreview,
    getAgentLlmLivePreview,
  )
  const liveKind = useSyncExternalStore(
    subscribeAgentLlmLivePreview,
    getAgentLlmLiveKind,
    getAgentLlmLiveKind,
  )
  return { liveLine, liveKind }
}
