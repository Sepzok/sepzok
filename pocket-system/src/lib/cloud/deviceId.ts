import { hostStorageGet, hostStorageSet } from '../hostStorage.ts'
const STORAGE_KEY = 'sepzok.cloud.deviceId'

function randomId(): string {
  const bytes = new Uint8Array(16)
  crypto.getRandomValues(bytes)
  return [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('')
}

export function getOrCreateDeviceId(): string {
  try {
    const existing = hostStorageGet(STORAGE_KEY)
    if (existing && existing.length >= 8) return existing
    const next = randomId()
    hostStorageSet(STORAGE_KEY, next)
    return next
  } catch {
    return randomId()
  }
}
