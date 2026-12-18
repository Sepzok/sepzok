// Baked by Vite. Runtime channel overrides must never enable native access.
declare const __PERSONAL_WEB__: boolean
export const PERSONAL_WEB =
  typeof __PERSONAL_WEB__ !== 'undefined' && __PERSONAL_WEB__

const packageActions = new Set([
  'share', 'shareMine', 'packApk', 'exportWeb', 'importBackup', 'castDisplay',
  'officialRepair', 'export', 'copy', 'permissions',
])

export function personalActionAllowed(id?: string): boolean {
  return !PERSONAL_WEB || !id || !packageActions.has(id)
}

export const PERSONAL_SANDBOX = 'allow-scripts allow-modals'
export const PERSONAL_PERMISSIONS =
  "camera 'none'; microphone 'none'; geolocation 'none'; clipboard-read 'none'; clipboard-write 'none'; accelerometer 'none'; gyroscope 'none'; magnetometer 'none'; web-share 'none'"
