export const CLOUD_API_PLUGIN_IDS = new Set([
  'cloud-api-facade',
  'cloud-official',
  'cloud-selfhost',
])

export function isCloudApiPluginId(id: string): boolean {
  return CLOUD_API_PLUGIN_IDS.has(id) || id.startsWith('cloud-selfhost:')
}

export type CloudApiBackendId = string

export type CloudApiRequestParams = {
  feature: string
  path: string
  init?: RequestInit & { auth?: boolean; backendId?: string }
  backendId?: string
}

export type CloudFnKind = 'rpc' | 'room' | 'pair'

export type CloudFnAcl = {
  ownerInvoke: boolean
  inviteJoin: boolean
}

export type CloudFnPublic = {
  id: string
  name: string
  kind: CloudFnKind
  appId: string
  backendId: string
  acl: CloudFnAcl
  owner?: boolean
  createdAt?: number
  updatedAt?: number
}

export type CloudFnBackend = {
  id: string
  label: string
  kind: 'official' | 'selfhost'
  apiBase: string | null
  signedIn: boolean
}

export type PairInboxDigestItem = {
  fnId: string
  name: string
  appId: string
  serviceAppId: string
  pairId: string
  unread: number
  online: boolean
  notifyDue: boolean
}

export type CloudApiFacade = {
  getApiBase: () => string | null
  getBackendId: () => CloudApiBackendId | null
  request: <T>(params: CloudApiRequestParams) => Promise<T>
  listBackends: () => CloudFnBackend[]
  publishFn: (spec: {
    name: string
    kind: CloudFnKind
    appId: string
    backendId: string
    id?: string
    serviceAppId?: string
    pairId?: string
    acl?: Partial<CloudFnAcl>
  }) => Promise<CloudFnPublic>
  listFns: (opts?: { appId?: string; backendId?: string }) => Promise<CloudFnPublic[]>
  discardFn: (id: string, backendId: string) => Promise<void>
  invokeFn: (
    id: string,
    backendId: string,
    body?: Record<string, unknown>,
  ) => Promise<unknown>
  createRoom: (
    id: string,
    backendId: string,
    body?: { title?: string },
  ) => Promise<unknown>
  joinRoom: (
    id: string,
    backendId: string,
    inviteCode: string,
  ) => Promise<unknown>
  sendRoom: (
    id: string,
    backendId: string,
    roomId: string,
    text: string,
  ) => Promise<unknown>
  pollRoom: (
    id: string,
    backendId: string,
    roomId: string,
    query?: { since?: string; sinceAt?: number },
  ) => Promise<unknown>
  pairOp: (
    id: string,
    backendId: string,
    body: Record<string, unknown>,
  ) => Promise<unknown>
  inboxDigest: (backendId: string) => Promise<{ items: PairInboxDigestItem[] }>
}