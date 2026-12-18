import { installChannelSlot } from './query.ts'

/**
 * android-oss-x-sideload slot for bridge tests.
 * profileId selects the role channel. The capability table is only the
 * switches those bridges consult; every other id stays off.
 */
export function installAndroidOssXSlot(): void {
  installChannelSlot({
    profileId: 'android-oss-x-sideload',
    capabilities: {
      'activity.steps': 'on',
      'alarm.exact': 'on',
      'composition.input': 'on',
      packApk: 'on',
    },
  })
}

export function clearChannelSlot(): void {
  installChannelSlot(null)
}
