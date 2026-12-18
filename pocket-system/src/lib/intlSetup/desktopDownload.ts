import { channelConfig } from '../capability/query.ts'

export function preferredDesktopDownloadUrl(): string {
  return channelConfig().desktopDownloadUrl
}

export function openDesktopDownload(): void {
  const url = preferredDesktopDownloadUrl()
  const host = globalThis.window
  if (!url || !host) return
  host.open(url, '_blank', 'noopener,noreferrer')
}
