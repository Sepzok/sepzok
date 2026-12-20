export const PREVIEW_STORAGE_SUFFIX = '::preview'

/** A preview namespace must be exactly one directory below apps/. */
export function isPreviewStorageAppId(id: string): boolean {
  if (!id.endsWith(PREVIEW_STORAGE_SUFFIX)) return false
  const base = id.slice(0, -PREVIEW_STORAGE_SUFFIX.length)
  return !!base && base === base.trim() && base !== '.' && base !== '..' &&
    !base.endsWith(PREVIEW_STORAGE_SUFFIX) && !/[\\/\u0000-\u001f]/.test(base)
}
