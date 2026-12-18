import { useCallback } from 'react'
import type { ChatMessage, PocketApp } from '../../../types'
import { createEventPorts } from './02-buildEventPorts.ts'
import type { ApplyStudioAgentEventPorts } from '../../../lib/studio/applyAgentEvent.ts'
import { executeStudioAgentRun } from './executeStudioAgentRun.ts'

export function useStudioRunAgent(scope: any) {
  const buildEventPorts = (): ApplyStudioAgentEventPorts => createEventPorts(scope)

  const runAgent = useCallback(
    async (
      userContent: string,
      baseApp: PocketApp,
      attachments?: ChatMessage['attachments'],
      opts?: Parameters<typeof executeStudioAgentRun>[4],
    ): Promise<{ ok: boolean }> =>
      executeStudioAgentRun(scope, userContent, baseApp, attachments, opts),
    [],
  )

  return { runAgent, buildEventPorts }
}
