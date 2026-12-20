import type { PocketApp } from '../../types.ts'
import { MemoryVfs } from '../durableStore/memoryVfs.ts'
import { executeStore } from '../durableStore/recordsV2.ts'
import { isStoreBridgeRequest, storeCapsFromApp, validateStoreBridgeRequest } from '../runtime/storeBridgeRequest.ts'

// Per-frame data, never a live app ID or a persistent tree. Serialize writes as the host does.
export function previewStore(
  files: PocketApp['files'],
  requestedCapabilities: PocketApp['requestedCapabilities'],
  recordContractVersion?: PocketApp['recordContractVersion'],
) {
  if (!files['db-schema.json']) return
  const caps = storeCapsFromApp({ files, requestedCapabilities })
  if (!caps.read && !caps.write && !caps.blob) return
  const vfs = new MemoryVfs()
  let pending = Promise.resolve()
  return (frame: Window | null, event: MessageEvent) => {
    const req = event.data
    if (!frame || event.source !== frame || !isStoreBridgeRequest(req)) return
    const response = { source: req.source, type: 'response', id: req.id }
    pending = pending.then(async () => {
      try {
        const { method, schema } = validateStoreBridgeRequest(req, {
          appId: 'preview', files, caps, recordContractVersion,
        })
        const result = await executeStore(vfs, 'preview', schema, method, req.params, caps)
        frame.postMessage({ ...response, result }, '*')
      } catch (error) {
        frame.postMessage({ ...response, error: String(error), code: (error as { code?: string })?.code }, '*')
      }
    })
  }
}
