import { useEffect, useState } from 'react'
import { Modal } from '../../../../src/components/Modal'
import { Button } from '../../../../src/components/Button'
import { useT } from '../../../../src/lib/i18n/react'
import { formatPointCount } from '../../../../src/lib/formatPointCount.ts'
import { formatQuotaResetDate } from '../../../../src/lib/formatTokenCount.ts'
import { readPointsAccount, type PointsAccount } from '../lib/points/pointsAccount.ts'
import { effectivePointsAccount } from '../lib/points/earnTopUpHelpers.ts'
import { cloudGetMe } from '../../../../src/lib/cloud/auth.ts'
import { getCloudSessionToken } from '../../../../src/lib/cloud/prefs.ts'
import {
  fetchPointsOffers,
  type PointsOffersPlatform,
} from '../../../../src/lib/points/pointsOffers.ts'
import { rewardedEarnSourceId, useEarnSourceTopUp } from '../lib/points/useEarnSourceTopUp.ts'
import { listEarnSources, type EarnContext, type EarnResult } from '../lib/points/earnSources.ts'
import type { RewardedPlan } from '../../../../src/lib/points/rewardedPlan.ts'
import {
  deriveTopUpPanel,
  isCurrentTopUpPlan,
  topUpSectionOrder,
  type RewardedAdStatus,
  type TopUpPanel,
} from '../lib/points/topUpPanel.ts'
import {
  isQuotaSheetUnauthorized,
  resolveQuotaSheetAuth,
  type QuotaSheetAuth,
} from '../lib/points/quotaSheetAuth.ts'
import { recordAndKeepMessage } from '../../../../src/lib/diagnostics/userFacingError.ts'
import { onBillingReturn } from '../../../../src/lib/billing/billingReturn.ts'
import { domesticPayAvailable } from '../../../../src/lib/billing/domesticPay.ts'
import { openSubscribe, subscribeAvailableOnBuild } from '../../../../src/lib/billing/subscribeEntry.ts'

type Props = {
  onClose: () => void
  appId: string | null
  lastSpend: number | null
  onGoSettings?: (section: string) => void
  /** Settings subpage uses embedded body; Studio and prompts keep the modal. */
  presentation?: 'modal' | 'embedded'
}

const PLAN_KEYS: Record<string, string> = {
  starter: 'studio.points.plan.starter',
  pro: 'studio.points.plan.pro',
  advanced: 'studio.points.plan.advanced',
}

function hasSessionToken(): boolean {
  return Boolean(getCloudSessionToken())
}

function earnContext(
  appId: string | null,
  platform: PointsOffersPlatform,
  sessionLive: boolean,
): EarnContext {
  return {
    appId,
    loggedIn: sessionLive,
    goLogin: () => {},
    platform,
  }
}

function waitText(ms: number): string {
  return String(Math.ceil(ms / 1000))
}

export function QuotaTopUpSheet({
  onClose,
  appId,
  lastSpend,
  onGoSettings,
  presentation = 'modal',
}: Props) {
  const t = useT()
  const reward = useEarnSourceTopUp({
    appId,
    onGoSettings: (s) => {
      onClose()
      onGoSettings?.(s)
    },
    tr: t,
    resumePeek: () => sessionStorage.getItem('sepzok.rewardAd.resume') === '1',
    resumeClear: () => sessionStorage.removeItem('sepzok.rewardAd.resume'),
  })
  const platform = reward.platform
  const [adStatus, setAdStatus] = useState<RewardedAdStatus | null>(null)
  const [plans, setPlans] = useState<RewardedPlan[]>([])
  const [offersPrimary, setOffersPrimary] = useState<'ads' | 'subscribe' | null>(null)
  const [subscribeOk, setSubscribeOk] = useState(false)
  const [initialAccount, setInitialAccount] = useState<PointsAccount | null>(null)
  const [readError, setReadError] = useState('')
  const [subNote, setSubNote] = useState('')
  const [plan, setPlan] = useState<string | null>(null)
  /** null until the first reload finishes — avoids flashing「登录已过期」while getMe runs. */
  const [sheetAuth, setSheetAuth] = useState<QuotaSheetAuth | null>(null)

  const reloadQuotaData = async () => {
    setReadError('')
    try {
      const tokenPresent = hasSessionToken()
      const [me, subOk] = await Promise.all([
        tokenPresent ? cloudGetMe() : Promise.resolve(null),
        subscribeAvailableOnBuild(),
      ])
      setSubscribeOk(subOk)
      const auth = resolveQuotaSheetAuth({ hasToken: tokenPresent, me })
      if (auth !== 'live' || !me) {
        setInitialAccount(null)
        setPlan(null)
        setPlans([])
        setOffersPrimary(null)
        setAdStatus(null)
        setSheetAuth(auth)
        return
      }
      setInitialAccount(readPointsAccount(me))
      setPlan(me.plan)
      setSheetAuth('live')
      const ctx = earnContext(appId, platform, true)
      try {
        const offers = await fetchPointsOffers(platform)
        setPlans(offers.plans)
        setOffersPrimary(offers.primary)
        const adsSource = listEarnSources().find((row) => row.id === rewardedEarnSourceId())
        if (adsSource?.loadRewardedAdStatus) {
          setAdStatus(await adsSource.loadRewardedAdStatus(ctx))
        } else {
          setAdStatus(null)
        }
      } catch (err) {
        if (isQuotaSheetUnauthorized(err)) {
          setInitialAccount(null)
          setPlan(null)
          setPlans([])
          setOffersPrimary(null)
          setAdStatus(null)
          setSheetAuth('expired')
          return
        }
        throw err
      }
    } catch (err) {
      // Keep a settled live/expired auth; only default the first paint when getMe itself failed.
      setSheetAuth((prev) => prev ?? 'guest')
      setReadError(
        recordAndKeepMessage(err, t('studio.points.readFailed'), {
          kind: 'host',
          tags: ['points', 'quota-sheet'],
          // Keep the product sentence on the sheet; journal still gets err.message.
          uiMessage: t('studio.points.readFailed'),
        }),
      )
    }
  }

  useEffect(() => {
    void reloadQuotaData()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    if (sheetAuth !== 'live') return undefined
    return onBillingReturn(() => {
      void reloadQuotaData()
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sheetAuth])

  const sessionLive = sheetAuth === 'live'
  const account = effectivePointsAccount(initialAccount, reward.refreshed)
  const panel: TopUpPanel = deriveTopUpPanel({
    adStatus,
    plans,
    offersPrimary,
    // Until auth settles, do not claim a live session (offers may still be loading).
    loggedIn: sessionLive,
    subscribeAvailable: subscribeOk,
    account: account
      ? { quotaRemaining: account.quotaRemaining, plan: plan ?? '', planExpiresAt: account.planExpiresAt }
      : null,
    lastSpend,
    now: Date.now(),
  })

  const balance = account ? account.quotaRemaining : null
  const lastResult: EarnResult | null = reward.lastResult
  const domesticSales = domesticPayAvailable()

  async function subscribe() {
    setSubNote('')
    const out = await openSubscribe()
    if (out.kind === 'failed') {
      setSubNote(
        recordAndKeepMessage(
          out.error,
          t(domesticSales ? 'studio.points.domesticSubscribeFailed' : 'studio.points.subscribeFailed'),
        ),
      )
    }
  }

  const ads = panel.ads
  const adsBusy = reward.busy
  const readFailed =
    readError !== '' || (reward.refreshed != null && reward.refreshed.account === null)
  const rewardPoints = account && account.quotaBonus.reward > 0 ? account.quotaBonus.reward : 0
  const purchasedPoints =
    account && account.quotaBonus.purchased > 0 ? account.quotaBonus.purchased : 0
  const bonusExpiry =
    account &&
    (rewardPoints > 0 || purchasedPoints > 0) &&
    account.quotaBonus.nextExpiryAt != null
      ? account.quotaBonus.nextExpiryAt
      : null

  function renderAds(key: 'ads') {
    if (!ads) return null
    return (
      <section key={key} className="quota-topup-section" data-topup-section="ads">
        <h3>{t('studio.points.adsTitle')}</h3>
        <p className="quota-topup-note">
          {t('studio.points.adsBody', {
            points: formatPointCount(ads.rewardPoints),
            granted: String(ads.grantedToday),
            cap: String(ads.dailyCap),
          })}
        </p>
        {ads.createsPerDay != null && ads.estimateCreatePoints != null ? (
          ads.estimateBasis === 'lastSpend' ? (
            <p className="quota-topup-note">
              {t('studio.points.estimateLast', {
                last: formatPointCount(ads.estimateCreatePoints),
                times: String(ads.createsPerDay),
              })}
            </p>
          ) : (
            <p className="quota-topup-note">
              {t('studio.points.estimateRef', {
                ref: formatPointCount(ads.estimateCreatePoints),
                times: String(ads.createsPerDay),
              })}
            </p>
          )
        ) : null}
        {ads.dailyFull ? <p className="quota-topup-note">{t('studio.points.dailyFull')}</p> : null}
        {!ads.dailyFull && ads.waitMs > 0 ? (
          <p className="quota-topup-note">
            {t('studio.points.waitBody', { seconds: waitText(ads.waitMs) })}
          </p>
        ) : null}
        {lastResult === 'credited' && balance != null ? (
          <p className="quota-topup-note">
            {t('studio.points.credited', {
              added: formatPointCount(ads.rewardPoints),
              total: formatPointCount(balance),
            })}
          </p>
        ) : null}
        {lastResult === 'closed' ? (
          <p className="quota-topup-note">{t('studio.points.closedNote')}</p>
        ) : null}
        {lastResult === 'failed' ? (
          <p className="quota-topup-note">{t('studio.points.failedNote')}</p>
        ) : null}
        {lastResult === 'credited' ? (
          <div className="quota-topup-actions">
            <Button variant="primary" onClick={onClose}>
              {t('studio.points.continueMake')}
            </Button>
            <Button
              variant="ghost"
              disabled={adsBusy || ads.dailyFull || ads.waitMs > 0}
              onClick={() => void reward.start()}
            >
              {t('studio.points.watchAgain')}
            </Button>
          </div>
        ) : null}
      </section>
    )
  }

  function renderSubscribe(key: 'subscribe') {
    const showRenew = panel.renewSoon && panel.planExpiresInDays != null
    if (!panel.subscribe && !showRenew) return null
    return (
      <section key={key} className="quota-topup-section" data-topup-section="subscribe">
        {panel.subscribe ? (
          <>
            <h3>
              {t(
                domesticSales ? 'studio.points.domesticSubscribeTitle' : 'studio.points.subscribeTitle',
              )}
            </h3>
            {panel.subscribe.plans.length > 0 ? (
              <ul className="quota-topup-plans">
                {panel.subscribe.plans.map((p) => {
                  const current = isCurrentTopUpPlan(plan, p.id)
                  return (
                    <li
                      key={p.id}
                      className={current ? 'quota-topup-plan is-current' : 'quota-topup-plan'}
                      aria-current={current ? 'true' : undefined}
                    >
                      <span className="quota-topup-plan-copy">
                        {t('studio.points.planLine', {
                          name: PLAN_KEYS[p.id] ? t(PLAN_KEYS[p.id]) : p.id,
                          points: formatPointCount(p.monthlyPoints),
                        })}
                      </span>
                      {current ? (
                        <span className="quota-topup-plan-badge">
                          {t('studio.points.currentPlan')}
                        </span>
                      ) : null}
                    </li>
                  )
                })}
              </ul>
            ) : null}
            {panel.subscribe.promoted && panel.ads?.dailyFull ? (
              <p className="quota-topup-note">
                {t(
                  domesticSales
                    ? 'studio.points.domesticSubscribePromotedNote'
                    : 'studio.points.subscribePromotedNote',
                )}
              </p>
            ) : null}
          </>
        ) : null}
        {showRenew ? (
          <p className="quota-topup-renew">
            {t('studio.points.renewSoon', { days: String(panel.planExpiresInDays) })}
          </p>
        ) : null}
      </section>
    )
  }

  function zoneActions() {
    const watch =
      ads && lastResult !== 'credited' ? (
        <Button
          key="watch"
          variant={panel.primary === 'ads' ? 'primary' : 'ghost'}
          disabled={adsBusy || ads.dailyFull || ads.waitMs > 0}
          loading={adsBusy}
          onClick={() => void reward.start()}
        >
          {t('studio.points.watch')}
        </Button>
      ) : null
    const subscribeButton = panel.subscribe ? (
      <Button
        key="subscribe"
        variant={panel.primary === 'subscribe' ? 'primary' : 'ghost'}
        onClick={() => void subscribe()}
      >
        {t(domesticSales ? 'studio.points.domesticSubscribe' : 'studio.points.subscribe')}
      </Button>
    ) : null
    const visible = topUpSectionOrder(panel.primary).flatMap((id) => {
      const node = id === 'ads' ? watch : subscribeButton
      return node ? [node] : []
    })
    if (visible.length === 0 && !subNote) return null
    return (
      <div className="quota-topup-section">
        {visible.length > 0 ? <div className="quota-topup-actions">{visible}</div> : null}
        {subNote ? <p className="quota-topup-note">{subNote}</p> : null}
      </div>
    )
  }

  const body = (
    <>
      {readFailed ? (
        <p className="quota-topup-error" role="alert">
          {t('studio.points.readFailed')}
        </p>
      ) : null}
      {balance != null || rewardPoints > 0 || purchasedPoints > 0 ? (
        <div className="quota-topup-balance">
          {balance != null ? (
            <p className="quota-topup-balance-total">
              {t('studio.points.balance', { points: formatPointCount(balance) })}
            </p>
          ) : null}
          {rewardPoints > 0 || purchasedPoints > 0 ? (
            <ul className="quota-topup-breakdown">
              {rewardPoints > 0 ? (
                <li>
                  {t('studio.points.breakdownReward', {
                    points: formatPointCount(rewardPoints),
                  })}
                </li>
              ) : null}
              {purchasedPoints > 0 ? (
                <li>
                  {t('studio.points.breakdownPurchased', {
                    points: formatPointCount(purchasedPoints),
                  })}
                </li>
              ) : null}
            </ul>
          ) : null}
          {bonusExpiry != null ? (
            <p className="quota-topup-note">
              {t('studio.points.expiresOn', {
                date: formatQuotaResetDate(bonusExpiry),
              })}
            </p>
          ) : null}
        </div>
      ) : null}

      {sheetAuth === 'guest' || sheetAuth === 'expired' ? (
        <section className="quota-topup-section">
          <p className="quota-topup-note">
            {sheetAuth === 'expired'
              ? t('studio.points.sessionExpired')
              : t('studio.points.loginBody')}
          </p>
          <div className="quota-topup-actions">
            <Button
              variant="primary"
              onClick={() => {
                onClose()
                onGoSettings?.('online-account')
              }}
            >
              {t('studio.points.login')}
            </Button>
          </div>
        </section>
      ) : null}

      {topUpSectionOrder(panel.primary).map((section) =>
        section === 'ads' ? renderAds(section) : renderSubscribe(section),
      )}
      {zoneActions()}
    </>
  )

  if (presentation === 'embedded') {
    return <div className="quota-topup quota-topup--embedded settings-stack">{body}</div>
  }

  return (
    <Modal
      className="decision-surface quota-topup-modal"
      bodyClassName="quota-topup"
      title={t('studio.points.title')}
      cancelLabel={t('studio.points.close')}
      onCancel={onClose}
    >
      {body}
    </Modal>
  )
}