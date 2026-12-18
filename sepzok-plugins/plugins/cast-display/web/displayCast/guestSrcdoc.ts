/**
 * Guest iframe document for 投到大屏.
 * File selection matches host preview: skip tests/**, order by HTML, flatten ESM.
 * Missing host bridges stay missing; sepzok.cloud.getApiBase is null on LAN.
 */

export {
  BUILD_GUEST_SRCDOC_JS,
  buildGuestSrcdoc,
  getBuildGuestSrcdocJs,
} from './buildGuestSrcdoc.mjs'

export const GUEST_IFRAME_SANDBOX =
  'allow-scripts allow-forms allow-modals allow-popups'
