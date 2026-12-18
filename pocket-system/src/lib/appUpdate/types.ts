export type AppUpdatePhase =
  | 'idle'
  | 'checking'
  | 'update_available'
  | 'up_to_date'
  | 'downloading'
  | 'verifying'
  | 'ready'
  | 'installing'
  | 'error'

export interface ShellLocalVersion {
  versionCode: number
  versionName: string
  packageName?: string
  defaultManifestUrl: string
  canRequestPackageInstalls: boolean
  /** Local install dropped the ad plugin. Release builds leave this false. */
  adsOmitted?: boolean
}

export interface AppUpdateManifest {
  versionCode: number
  versionName: string
  apkUrl: string
  sha256: string
  force: boolean
  notes: string
  publishedAt: string
  /** 0–100. Absent means every install may see an optional newer-version prompt. */
  rollout?: number
  /** Prompt (do not block) when the installed versionCode is below this. */
  minVersionCode?: number
  /** Prompt to move to latest when the installed versionCode is listed. */
  revoked?: number[]
}

export interface AppUpdateCheckResult extends AppUpdateManifest {
  updateAvailable: boolean
  /** Required copy. The prompt can still be dismissed. */
  updateRequired?: boolean
  /** Why the prompt is offered. Absent on an up-to-date check. */
  updateReason?: 'newer' | 'minVersion' | 'revoked'
  localVersionCode: number
  phase: AppUpdatePhase
}

export interface AppUpdateNativeEvent {
  event: string
  phase?: AppUpdatePhase
  bytesReceived?: number
  totalBytes?: number
  error?: string
  code?: string
  updateAvailable?: boolean
  versionCode?: number
  versionName?: string
  force?: boolean
  notes?: string
  reason?: string
}

export class AppUpdateError extends Error {
  readonly status: number
  readonly code?: string

  constructor(message: string, status = 500, code?: string) {
    super(message)
    this.name = 'AppUpdateError'
    this.status = status
    this.code = code
  }
}
