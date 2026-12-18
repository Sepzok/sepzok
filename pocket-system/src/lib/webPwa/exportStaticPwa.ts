import { zipSync } from 'fflate'
import type { PocketApp } from '../../types.ts'
import {
  renderAppIconPngBase64,
  renderLetterIconPngBase64,
} from '../appIcons/raster.ts'
import { t } from '../i18n/runtime.ts'
import { assembleStaticPwaTree } from './assembleStaticTree.ts'
import {
  canExportStaticPwa,
  exportStaticPwaBlockedReason,
} from './eligibility.ts'
import {
  WEB_PWA_ICON_192,
  WEB_PWA_MANIFEST,
  WEB_PWA_RUNTIME_SCRIPT,
} from './constants.ts'

export type ExportStaticPwaResult = {
  bytes: Uint8Array
  fileName: string
  /** Paths present in the zip (for tests). */
  paths: string[]
}

function blockedMessage(reason: string): string {
  const key = `library.apps.exportWeb.blocked.${reason}`
  const msg = t(key)
  return msg === key ? t('library.apps.exportWeb.failed') : msg
}

function safeFileStem(name: string): string {
  const raw = (name || 'app').trim() || 'app'
  return raw.replace(/[/\\?%*:|"<>]/g, '_').slice(0, 48)
}

async function resolveIconPng(app: PocketApp): Promise<string | null> {
  if (app.icon) {
    const fromIcon = await renderAppIconPngBase64(app.icon, 512)
    if (fromIcon) return fromIcon
  }
  return renderLetterIconPngBase64(app.name || 'A', 512)
}

/**
 * Build a static PWA zip for user self-hosting (HTTPS → Add to Home Screen).
 */
export async function exportStaticPwa(app: PocketApp): Promise<ExportStaticPwaResult> {
  const blocked = exportStaticPwaBlockedReason(app)
  if (blocked) throw new Error(blockedMessage(blocked))
  if (!canExportStaticPwa(app)) {
    throw new Error(t('library.apps.exportWeb.failed'))
  }

  const iconPngBase64 = await resolveIconPng(app)
  const tree = assembleStaticPwaTree({ app, iconPngBase64 })
  const zipInput: Record<string, Uint8Array> = {}
  const paths: string[] = []
  for (const [path, bytes] of Object.entries(tree)) {
    zipInput[path] = bytes
    paths.push(path)
  }
  paths.sort()
  const bytes = zipSync(zipInput, { level: 6 })
  return {
    bytes,
    fileName: `${safeFileStem(app.name)}-web.zip`,
    paths,
  }
}

/** Shape guards used by unit tests. */
export function assertStaticPwaZipShape(paths: string[]): void {
  const need = [
    'index.html',
    WEB_PWA_MANIFEST,
    WEB_PWA_RUNTIME_SCRIPT,
    WEB_PWA_ICON_192,
  ]
  for (const p of need) {
    if (!paths.includes(p)) {
      throw new Error(`static PWA zip missing ${p}`)
    }
  }
}
