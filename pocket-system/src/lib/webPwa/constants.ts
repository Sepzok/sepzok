/** Default on-open backup reminder interval (7 days). Locked by tests. */
export const WEB_PWA_BACKUP_INTERVAL_MS = 7 * 24 * 60 * 60 * 1000

export const WEB_PWA_BACKUP_FORMAT = 'sepzok-web-pwa-backup' as const
export const WEB_PWA_BACKUP_VERSION = 1 as const

/** Keys managed by the thin runtime (not part of app business storage export). */
export const WEB_PWA_RUNTIME_KEY_PREFIX = '__sepzokWebPwa.'

export const WEB_PWA_LAST_BACKUP_AT_KEY = `${WEB_PWA_RUNTIME_KEY_PREFIX}lastBackupAt`
export const WEB_PWA_SNOOZE_DAY_KEY = `${WEB_PWA_RUNTIME_KEY_PREFIX}snoozeDay`
export const WEB_PWA_HAD_DATA_KEY = `${WEB_PWA_RUNTIME_KEY_PREFIX}hadBackupableData`

export const WEB_PWA_RUNTIME_SCRIPT = 'sepzok-web-pwa.js'
export const WEB_PWA_MANIFEST = 'manifest.webmanifest'
export const WEB_PWA_SERVICE_WORKER = 'sw.js'
export const WEB_PWA_ICON_192 = 'icons/icon-192.png'
export const WEB_PWA_ICON_512 = 'icons/icon-512.png'
