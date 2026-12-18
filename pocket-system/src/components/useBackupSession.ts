import { useSyncExternalStore } from 'react'
import { getCloudSessionToken, subscribeCloudSession } from '../lib/cloud/index.ts'
import { cloudAccountGeneration } from '../lib/cloud/prefs.ts'

function backupAccount() {
  // The account profile can arrive later without a session notification.
  return getCloudSessionToken() ? cloudAccountGeneration() : null
}

export function useBackupSession() {
  return useSyncExternalStore(subscribeCloudSession, backupAccount, () => null)
}
