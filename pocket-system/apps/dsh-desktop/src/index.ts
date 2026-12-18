/**
 * Host half of sepzok-dsh-desktop: loopback workspace bridge for phone coding.
 * Runs inside DeepSeek Harness / DSH Host (dsh-agent-loop). Client UI is ./client.
 */
import {
  startWorkspaceBridgeServer,
  createWorkspaceBridgeStore,
  DEFAULT_WORKSPACE_BRIDGE_PORT,
} from './host/workspaceBridgeServer.mjs'
import { createDeepSeekTurnRunner } from './host/deepseekTurnRunner.mjs'

export const name = 'sepzok-dsh-desktop'
/**
 * sessions hard so the plugin mounts; agents/llm arrive with agent-loop —
 * nested inject starts the bridge once they are live (same pattern as
 * dsh-deepseek-account).
 */
export const inject = ['sessions']

type HostCtx = {
  effect: (fn: () => void | (() => void), label?: string) => void
  inject: (
    deps: string[],
    fn: (child: HostCtx) => void | (() => void),
  ) => unknown
  reflect?: { get: (name: string, strict?: boolean) => unknown }
  sessions: unknown
  agents?: unknown
  llm?: unknown
  sessionProjections?: unknown
  on?: (...args: unknown[]) => () => void
  logger?: { info?: (m: string) => void; warn?: (m: string) => void }
}

function startBridge(ctx: HostCtx): () => void | Promise<void> {
  const store = createWorkspaceBridgeStore()
  const runner = createDeepSeekTurnRunner(ctx as never, store)
  let closed = false
  let handle: { close: () => Promise<void>; port: number } | null = null

  startWorkspaceBridgeServer({
    port: DEFAULT_WORKSPACE_BRIDGE_PORT,
    store,
    runner,
  })
    .then((h) => {
      if (closed) return h.close()
      handle = h
      ctx.logger?.info?.(
        `[sepzok-dsh-desktop] workspace bridge on 127.0.0.1:${h.port}`,
      )
    })
    .catch((err) => {
      ctx.logger?.warn?.(
        `[sepzok-dsh-desktop] workspace bridge failed: ${
          err instanceof Error ? err.message : String(err)
        }`,
      )
    })

  return () => {
    closed = true
    try {
      runner.dispose()
    } catch {
      /* ignore */
    }
    const h = handle
    handle = null
    return h?.close?.()
  }
}

export function apply(ctx: HostCtx): void {
  ctx.effect(() => {
    // Wait for agent-loop services; then bind runner to a context that can
    // read agents/llm without soft reflect.
    const fiber = ctx.inject(
      [
        'agents',
        'llm',
        'sessionProjections',
        'sessionPersistence',
        'agentPresets',
      ],
      (child) => {
        child.effect(() => startBridge(child), 'sepzok-dsh-desktop: bridge+agents')
      },
    )
    return () => {
      try {
        // Fiber may expose dispose; ignore if not.
        const d = fiber as { dispose?: () => void }
        d?.dispose?.()
      } catch {
        /* ignore */
      }
    }
  }, 'sepzok-dsh-desktop: wait agents')
}
