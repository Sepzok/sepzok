import { offersOfficialLogin } from './aiGuidance.ts'
/**
 * First-entry task card live check. Pure rules live in channelGuideResolver.
 */
import { playerBootOn } from '../capability/query.ts'
import { isByokShippingAllowed } from '../cloud/byokUi.ts'
import { getCloudSessionToken } from '../cloud/prefs.ts'
import { hasSavedOwnAiKey, readDefaultOnDeviceStackReady } from './connect.ts'
import { hasLocalAppStudioModel } from '../studio/createOffline.ts'
import {
  readChannelGuideSeen,
  resolveChannelGuide,
  type ChannelGuideKind,
} from './channelGuideResolver.ts'

export {
  CHANNEL_GUIDE_KEY,
  markChannelGuideSeen,
  readChannelGuideSeen,
  resolveChannelGuide,
  type ChannelGuideInput,
  type ChannelGuideKind,
} from './channelGuideResolver.ts'

/** Live check: call on the home idle lane, not in the boot path. */
export function readLiveChannelGuide(input: {
  intlSetupPending: boolean
}): ChannelGuideKind | null {
  const onDeviceReady = (() => {
    try {
      return readDefaultOnDeviceStackReady() || hasLocalAppStudioModel()
    } catch {
      return false
    }
  })()
  return resolveChannelGuide({
    guideSeen: readChannelGuideSeen(),
    playerBoot: playerBootOn(),
    intlSetupPending: input.intlSetupPending,
    hasSession: Boolean(getCloudSessionToken()),
    hasOwnKey: hasSavedOwnAiKey(),
    onDeviceReady,
    loginAllowed: offersOfficialLogin(),
    byokAllowed: isByokShippingAllowed(),
  })
}
