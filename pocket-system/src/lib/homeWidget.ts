import type { AppFileMap, HomeWidget, HomeWidgetSize, PocketApp } from '../types.ts'

export const HOME_WIDGET_SIZES = ['s', 'm', 'l'] as const
export const HOME_WIDGET_DEFAULT_ENTRY = 'widget.html'

export const HOME_WIDGET_CELL_COST: Record<HomeWidgetSize, number> = {
  s: 1,
  m: 2,
  l: 4,
}

export function isHomeWidgetSize(value: unknown): value is HomeWidgetSize {
  return value === 's' || value === 'm' || value === 'l'
}

function cleanWidgetEntry(raw: unknown): string | null {
  if (typeof raw !== 'string') return null
  const entry = raw.trim().replace(/^\.\//, '').replace(/^\/+/, '')
  if (!entry || entry.includes('..') || entry.includes('\\')) return null
  return entry
}

/** Shape only — list stubs have empty files, so do not require the entry byte. */
export function parseHomeWidgetMeta(raw: unknown): HomeWidget | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined
  const rec = raw as Record<string, unknown>
  const entry = cleanWidgetEntry(rec.entry)
  if (!entry) return undefined
  if (!isHomeWidgetSize(rec.size)) return undefined
  return { entry, size: rec.size }
}

export function homeWidgetEntryExists(
  entry: string,
  files: AppFileMap | Record<string, unknown> | undefined,
): boolean {
  if (!files) return false
  return Object.prototype.hasOwnProperty.call(files, entry)
}

/**
 * Studio / set_meta path: reject malformed rows and missing files.
 * null clears (caller handles).
 */
export function normalizeHomeWidgetArg(
  raw: unknown,
  files: AppFileMap | Record<string, unknown>,
): HomeWidget {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('homeWidget 须为 { entry, size }，或传 null 清除')
  }
  const rec = raw as Record<string, unknown>
  const entry = cleanWidgetEntry(rec.entry)
  if (!entry) {
    throw new Error('homeWidget.entry 须为应用内文件路径（如 widget.html）')
  }
  if (!isHomeWidgetSize(rec.size)) {
    throw new Error('homeWidget.size 须为 s | m | l')
  }
  if (!homeWidgetEntryExists(entry, files)) {
    throw new Error(`homeWidget 入口文件不存在：${entry}`)
  }
  return { entry, size: rec.size }
}

/** Import / package path: keep a valid row only. */
export function normalizeHomeWidget(
  raw: unknown,
  files?: AppFileMap | Record<string, unknown>,
): HomeWidget | undefined {
  const meta = parseHomeWidgetMeta(raw)
  if (!meta) return undefined
  if (files && Object.keys(files).length > 0 && !homeWidgetEntryExists(meta.entry, files)) {
    return undefined
  }
  return meta
}

export function hasDeclaredHomeWidget(
  app: Pick<PocketApp, 'homeWidget'>,
): boolean {
  return Boolean(parseHomeWidgetMeta(app.homeWidget))
}

export function resolveHomeWidget(
  app: Pick<PocketApp, 'homeWidget' | 'files'>,
): HomeWidget | null {
  const meta = parseHomeWidgetMeta(app.homeWidget)
  if (!meta) return null
  if (
    app.files &&
    Object.keys(app.files).length > 0 &&
    !homeWidgetEntryExists(meta.entry, app.files)
  ) {
    return null
  }
  return meta
}
