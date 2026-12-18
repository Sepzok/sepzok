import { PERSONAL_WEB } from '../personalWeb.ts'

// Only the mainland service has object storage for library backups.
// This restriction does not apply to local import and export.
export function supportsCloudBackup(region: string | undefined, personalWeb: boolean): boolean {
  return region === 'cn' && !personalWeb
}

export const CLOUD_BACKUP_AVAILABLE = supportsCloudBackup(
  import.meta.env?.VITE_CLOUD_REGION,
  PERSONAL_WEB,
)
