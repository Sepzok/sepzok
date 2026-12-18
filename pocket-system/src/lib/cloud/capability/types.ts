/** Generic cloud capability provider (Sepzok is one vendor). */

export type CloudCapKind = 'thin_backend' | 'open_channel' | 'match'

export type CloudCapCapability =
  | 'app_store'
  | 'data_store'
  | 'thin_backend'
  | 'open_channel'
  | 'match'

export type CloudProcessStatus =
  | 'created'
  | 'starting'
  | 'running'
  | 'stopped'
  | 'offline'
  | 'error'

export type CloudAppMeta = {
  id: string
  name: string
  packageKey: string
  updatedAt: number
  sizeBytes?: number
  summary?: string
  /** Capability provider id (sepzok-official | mine:{serverId}). */
  providerId?: string
}

export type CloudDataRow = {
  package_key: string
  key: string
  value: string
  updated_at: string
  deleted_at: string | null
}

export type CloudProcess = {
  id: string
  kind: CloudCapKind
  title: string
  status: CloudProcessStatus
  nodeId: string | null
  createdAt: number
  updatedAt: number
  detail?: string
}

export type CloudNode = {
  id: string
  label: string
  kind: 'official' | 'desktop' | 'other'
  online: boolean
  lastHeartbeatAt: number
  capabilities: CloudCapKind[]
}

export type CloudAdmission = {
  token: string
  url: string
  expiresAt: number
  processId: string
  kind: CloudCapKind
}

export interface CloudCapabilityProvider {
  readonly id: string
  readonly label: string
  readonly capabilities: readonly CloudCapCapability[]
  ensureAuth(): Promise<void>
  listApps(): Promise<CloudAppMeta[]>
  putApp(input: {
    id: string
    name: string
    packageKey: string
    body: Uint8Array
    summary?: string
  }): Promise<CloudAppMeta>
  getApp(id: string): Promise<{ meta: CloudAppMeta; body: ArrayBuffer }>
  deleteApp(id: string): Promise<void>
  listData(packageKey: string): Promise<CloudDataRow[]>
  putData(row: CloudDataRow): Promise<CloudDataRow>
  getData(packageKey: string, key: string): Promise<CloudDataRow | null>
  listProcesses(): Promise<CloudProcess[]>
  createProcess(input: {
    kind: CloudCapKind
    title: string
    spec?: Record<string, unknown>
  }): Promise<CloudProcess>
  startProcess(id: string): Promise<CloudProcess>
  stopProcess(id: string): Promise<CloudProcess>
  processStatus(id: string): Promise<CloudProcess>
  admit(processId: string): Promise<CloudAdmission>
  listNodes(): Promise<CloudNode[]>
}
