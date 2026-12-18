import { nativeAlertClearStore } from '../alertNative.ts'
import { nativeRemindClearStore } from '../remindNative.ts'

/** Drop native AlarmManager / UNUserNotification records for the previous workspace. */
export async function clearNativeWorkspaceNotify(): Promise<void> {
  try {
    nativeRemindClearStore()
  } catch {
    /* desktop / tests / older builds */
  }
  try {
    await nativeAlertClearStore()
  } catch {
    /* desktop / tests / older builds */
  }
}
