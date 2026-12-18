/**
 * Shipping builds whose channel list omits ondevice-base resolve here.
 * Disk inventory stays empty and the native bridge is not called.
 */
import type { NativeDiskItem } from './types.ts'

export function canUseOnDeviceStorageBridge(): boolean {
  return false
}

export class OnDeviceStorageError extends Error {
  readonly code: string
  constructor(message: string, code = 'ondevice_storage') {
    super(message)
    this.name = 'OnDeviceStorageError'
    this.code = code
  }
}

export function readNativeDiskInventory(): NativeDiskItem[] {
  return []
}
