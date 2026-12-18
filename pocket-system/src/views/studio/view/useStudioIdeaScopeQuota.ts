import {
  useEarnSourceTopUp,
} from '../../../lib/points/useEarnSourceTopUp.ts'

const RESUME_KEY = 'sepzok.rewardAd.resume'

export function useStudioIdeaScopeQuota(studioBag: Record<string, any>) {
  const { app, onGoSettings, tr } = studioBag

  const reward = useEarnSourceTopUp({
    appId: app.id,
    onGoSettings,
    tr,
    resumePeek: () => sessionStorage.getItem(RESUME_KEY) === '1',
    resumeClear: () => sessionStorage.removeItem(RESUME_KEY),
  })
  return {
    rewardAdBusy: reward.busy,
    rewardAdNote: reward.note,
    rewardAdsOn: reward.earnOn,
    startRewardAd: reward.start,
  }
}