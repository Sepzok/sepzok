/**
 * Host storage keys. Leaf module: no imports, so modules that are part of an
 * import cycle (workspace chrome, durable runtime) can read the keys without
 * pulling the whole graph in. Defining modules re-export from here.
 */

export const LAST_SESSION_KEY = 'sepzok.lastSession.v2'
export const LAYOUT_STORAGE_KEY = 'sepzok.layout.v1'
export const APP_CATEGORIES_KEY = 'sepzok.appCategories.v1'
export const RECENT_APPS_KEY = 'sepzok.recentAppIds.v1'
export const SKIN_STORAGE_KEY = 'sepzok.skin.v1'
export const SPEECH_IO_PREF_KEY = 'sepzok.speech.io.v1'
export const LAST_PHONE_KEY = 'sepzok.cloud.lastPhone'
