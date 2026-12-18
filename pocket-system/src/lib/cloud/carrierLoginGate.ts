/**
 * Compile-time carrier-login gate. Leaf module: imports nothing, so locale
 * catalogs can read it without pulling the fusion-login implementation (and
 * its i18n runtime dependency) into the module graph. Channel builds may bind this leaf to a
 * different implementation through the plugin alias map.
 */
export const FUSION_CARRIER_LOGIN_BUILD = false
