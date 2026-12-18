import { CLOUD_BACKUP_AVAILABLE } from '../../lib/cloud/backupAvailability.ts'
import { AppBackupPanel } from '../AppBackupPanel'
import { useBackupSession } from '../useBackupSession.ts'
import type { SettingsPage } from '../../lib/settingsNav'

export function OnlineAppBackupPage({
  onNavigate,
  onMessage,
  onError,
}: {
  onNavigate: (page: SettingsPage) => void
  onMessage?: (msg: string) => void
  onError?: (msg: string) => void
}) {
  const generation = useBackupSession()
  if (!CLOUD_BACKUP_AVAILABLE) return null
  return (
    <AppBackupPanel
      key={generation ?? 'signed-out'}
      signedIn={generation != null}
      onMessage={onMessage}
      onError={onError}
      onGoAccount={() => onNavigate('online-account')}
    />
  )
}
