import { authorizePrivateAccess, type PrivateAccessContext } from './privateAccess.ts'
import { privateDocument } from './privateDocument.ts'
import { handleUserFileMethod } from '../filesSave.ts'

export type FilesBridgeRequest = {
  source: 'sepzok-files'
  type: 'request'
  id: number
  method: string
  params?: Record<string, unknown>
}

const FILES_BRIDGE_METHODS = new Set([
  'readPrivate', 'writePrivate', 'removePrivate',
  'available',
  'begin',
  'append',
  'finish',
  'cancel',
])

export function isFilesBridgeRequest(data: unknown): data is FilesBridgeRequest {
  if (!data || typeof data !== 'object') return false
  const d = data as FilesBridgeRequest
  return (
    d.source === 'sepzok-files' &&
    d.type === 'request' &&
    typeof d.id === 'number' &&
    typeof d.method === 'string' &&
    FILES_BRIDGE_METHODS.has(d.method)
  )
}

export async function handleFilesBridgeRequest(
  req: FilesBridgeRequest,
  appId?: string,
  preview = false,
  access?: PrivateAccessContext,
): Promise<unknown> {
  if (req.method.endsWith('Private')) {
    const grant = await authorizePrivateAccess(access, appId, preview, req.method)
    if (!grant.current()) throw new Error('Private access expired')
    try {
      const result = await privateDocument(appId, preview, req.method, req.params?.value)
      if (!grant.current()) throw new Error('Private access expired')
      if (req.method === 'removePrivate') grant.revoke()
      return result
    } catch (error) {
      if (req.method === 'readPrivate') grant.revoke()
      throw error
    }
  }
  return handleUserFileMethod(req.method, req.params)
}
