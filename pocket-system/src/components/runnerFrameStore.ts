import type { RunnerFrameOnMessageCtx } from './runnerFrameOnMessage.ts'
import { handleStoreBridgeRequest, storeCapsFromApp, type StoreBridgeRequest } from '../lib/runtime/storeBridgeHost.ts'
import { isStoreErrorCode } from '../lib/durableStore/appObjectStore.ts'

export async function respondToStore(
  ctx: RunnerFrameOnMessageCtx,
  source: MessageEventSource | null,
  req: StoreBridgeRequest,
  appId: string,
  reply: (source: MessageEventSource | null, id: number, result?: unknown, error?: string, channel?: string, code?: string) => void,
) {
  try {
    const app = ctx.lightAppBridgeSource ?? {
      files: ctx.files,
      requestedCapabilities: [],
    }
    const result = await handleStoreBridgeRequest(req, {
      appId: appId,
      files: ctx.files,
      caps: storeCapsFromApp(app),
      recordContractVersion: ctx.lightAppBridgeSource?.recordContractVersion,
    })
    reply(source, req.id, result, undefined, 'sepzok-store')
  } catch (err) {
    const code =
      err &&
      typeof err === 'object' &&
      isStoreErrorCode((err as { code?: unknown }).code)
        ? (err as { code: string }).code
        : undefined
    reply(
      source,
      req.id,
      undefined,
      ctx.bridgeFail('host', err, ['bridge', 'store']),
      'sepzok-store',
      code,
    )
  }
}
