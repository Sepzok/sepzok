/** Desktop file pick + encode for the Vite nearby host. OS picker, not the Android bridge. */

import { t } from '../../../../src/lib/i18n/runtime.ts'
import type { NearbyFileItem, NearbyPickSource } from '../../../../src/lib/transferTypes.ts'
import { TRANSFER_MAX_DESKTOP_FILE_BYTES } from '../../../../src/lib/transferTypes.ts'

const desktopFiles = new Map<string, File>()

type FilePicker = (source: NearbyPickSource) => Promise<File[]>

let testPicker: FilePicker | null = null

/** Test-only override. */
export function __setDesktopFilePickerForTests(picker: FilePicker | null): void {
  testPicker = picker
}

export function __clearDesktopFilesForTests(): void {
  desktopFiles.clear()
}

function newDesktopUri(): string {
  const id =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(16).slice(2)}`
  return `desktop-file:${id}`
}

function pickWithInput(source: NearbyPickSource): Promise<File[]> {
  return new Promise((resolve) => {
    if (typeof document === 'undefined') {
      resolve([])
      return
    }
    const input = document.createElement('input')
    input.type = 'file'
    input.multiple = true
    if (source === 'album') input.accept = 'image/*,video/*'
    input.style.display = 'none'
    const finish = (files: File[]) => {
      input.remove()
      resolve(files)
    }
    input.addEventListener('change', () => {
      finish(Array.from(input.files || []))
    })
    input.addEventListener('cancel', () => finish([]))
    document.body.appendChild(input)
    input.click()
  })
}

export async function pickDesktopFiles(
  source: NearbyPickSource,
): Promise<NearbyFileItem[]> {
  const files = testPicker ? await testPicker(source) : await pickWithInput(source)
  const items: NearbyFileItem[] = []
  for (const file of files) {
    if (file.size > TRANSFER_MAX_DESKTOP_FILE_BYTES) {
      throw new Error(
        t('errors.transfer.fileTooLarge', {
          maxMb: TRANSFER_MAX_DESKTOP_FILE_BYTES / 1024 / 1024,
        }),
      )
    }
    const uri = newDesktopUri()
    desktopFiles.set(uri, file)
    const item: NearbyFileItem = {
      uri,
      fileName: file.name || 'file',
      size: file.size,
    }
    if (file.type) item.mime = file.type
    items.push(item)
  }
  return items
}

function bytesToB64(bytes: Uint8Array): string {
  let bin = ''
  const chunk = 0x8000
  for (let i = 0; i < bytes.length; i += chunk) {
    bin += String.fromCharCode(...bytes.subarray(i, i + chunk))
  }
  return btoa(bin)
}

export async function encodeDesktopSendItems(items: NearbyFileItem[]): Promise<
  Array<{ fileName: string; mime: string; bytesB64: string; size: number }>
> {
  const out: Array<{
    fileName: string
    mime: string
    bytesB64: string
    size: number
  }> = []
  for (const item of items) {
    const file = desktopFiles.get(item.uri)
    if (!file) {
      throw new Error(t('errors.transfer.filesRequired'))
    }
    if (file.size > TRANSFER_MAX_DESKTOP_FILE_BYTES) {
      throw new Error(
        t('errors.transfer.fileTooLarge', {
          maxMb: TRANSFER_MAX_DESKTOP_FILE_BYTES / 1024 / 1024,
        }),
      )
    }
    const bytes = new Uint8Array(await file.arrayBuffer())
    out.push({
      fileName: item.fileName || file.name || 'file',
      mime: item.mime || file.type || 'application/octet-stream',
      bytesB64: bytesToB64(bytes),
      size: bytes.byteLength,
    })
  }
  return out
}
