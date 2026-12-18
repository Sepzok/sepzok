import { aiGuidance } from '../lib/firstRun/aiGuidance.ts'
import { requestHostConfirm } from '../lib/hostDialog.ts'
import type { SettingsPage } from '../lib/settingsNav.ts'
import { useRef, useState } from 'react'
import { PointsGateNotice } from './PointsGateNotice.tsx'
import { HomeRemixPreview } from './HomeRemixPreview'
import {
  generateDiscoverIdeaBatch,
} from '../lib/createGuide/discoverIdeaBatch.ts'
import {
  ideaQuotaPointsSnapshot,
  officialCreateIdeaTransport,
  planIdeaRequest,
} from '../lib/createGuide/ideaPointsGate.ts'
import {
  readPointsGate,
  type PointsGateSnapshot,
} from '../lib/cloud/pointsGate.ts'
import { hasApiKey, loadSettings } from '../lib/settings.ts'
import {
  hasRemixLayoutPreview,
  homeRemixCardTitle,
  homeRemixSeedPrompt,
  homeRemixUserPrompt,
  listDiscoverFeedItems,
  listHomeRemixItems,
  remixPreviewShape,
  type RemixFeedItem,
} from '../lib/createGuide/homeRemix.ts'
import { useLocale, useT } from '../lib/i18n/react'
import '../styles/home-remix.css'
import '../styles/home-remix-embed.css'

interface Props {
  /** Empty-home footer only; create stays in the home options menu. */
  onGoSettings?: (page?: SettingsPage) => void
  onDiscover?: () => void
  onSame: (prompt: string, opts?: { name?: string; replayId?: string }) => void
  /** Discover menu: cards only, no empty-home lead. */
  embed?: boolean
}

function CatalogCard({
  item,
  locale,
  same,
  onSame,
}: {
  item: RemixFeedItem
  locale: 'zh-CN' | 'en'
  same: string
  onSame: (prompt: string, opts?: { name?: string; replayId?: string }) => void
}) {
  const layout = hasRemixLayoutPreview(item) ? item.preview : undefined
  const prompt = homeRemixUserPrompt(item, locale)
  return (
    <li>
      <button
        type="button"
        className={
          layout ? 'home-remix-card' : 'home-remix-card home-remix-card--idea'
        }
        data-example={
          item.source === 'catalog'
            ? item.exampleId
            : item.source === 'promo'
              ? item.replayId
              : item.id
        }
        onClick={() =>
          onSame(homeRemixSeedPrompt(item, locale), {
            name: homeRemixCardTitle(item, locale),
            ...(item.source === 'promo' ? { replayId: item.replayId } : {}),
          })
        }
      >
        {layout ? (
          <span
            className="home-remix-figure"
            data-shape={remixPreviewShape(layout)}
            aria-hidden
          >
            <HomeRemixPreview kind={layout} locale={locale} />
          </span>
        ) : null}
        <span className="home-remix-name">{homeRemixCardTitle(item, locale)}</span>
        <span className="home-remix-prompt" title={prompt}>
          {prompt}
        </span>
        <span className="home-remix-cta">{same}</span>
      </button>
    </li>
  )
}

export function HomeRemixGallery({
  onGoSettings,
  onDiscover,
  onSame,
  embed = false,
}: Props) {
  const t = useT()
  const locale = useLocale()
  const same = t('chrome.empty.home.same')
  const homeItems = embed ? null : listHomeRemixItems()
  const [feed, setFeed] = useState<RemixFeedItem[]>(() =>
    embed ? listDiscoverFeedItems() : [],
  )
  const [busy, setBusy] = useState(false)
  const [feedPointsBlock, setFeedPointsBlock] =
    useState<PointsGateSnapshot | null>(null)
  const loadingRef = useRef(false)
  const [failure, setFailure] = useState<'provider' | 'request' | null>(null)

  async function appendMore() {
    if (!embed || loadingRef.current) return
    setFailure(null)
    setFeedPointsBlock(null)
    loadingRef.current = true
    setBusy(true)
    try {
      let officialReady = false
      try {
        const { isOfficialAiProviderAvailable } = await import(
          '../lib/cloud/serviceProfile.ts'
        )
        officialReady = isOfficialAiProviderAvailable()
      } catch {
        officialReady = false
      }
      if (!hasApiKey(loadSettings()) && !officialReady) {
        const guide = aiGuidance()
        if (!onGoSettings) setFailure('provider')
        else if (await requestHostConfirm({
          title: t(guide.page === 'online-account' ? 'studio.login.title' : 'studio.connectGate.title'),
          body: t(guide.body), confirmLabel: t(guide.action),
        })) onGoSettings(guide.page)
        return
      }
      const official = officialCreateIdeaTransport()
      const gateSnap = readPointsGate('create')
      if (planIdeaRequest({ official, snapshot: gateSnap }) === 'blocked') {
        setFeedPointsBlock(gateSnap)
        return
      }
      const next = await generateDiscoverIdeaBatch({
        locale: locale === 'en' ? 'en' : 'zh-CN',
      })
      setFeed((cur) => [...cur, ...next])
    } catch (err) {
      setFailure('request')
      const quotaSnap = await ideaQuotaPointsSnapshot(err)
      if (quotaSnap) {
        setFailure(null)
        setFeedPointsBlock(quotaSnap)
      }
    } finally {
      loadingRef.current = false
      setBusy(false)
    }
  }

  return (
    <div
      className={embed ? 'home-remix home-remix--embed' : 'home-remix'}
    >
      {embed ? null : (
        <header className="home-remix-lead">
          <h2 className="home-remix-title">
            {t('chrome.empty.home.remixTitle')}
          </h2>
          {onDiscover ? (
            // In the header, not the foot: the foot sat under the dock/composer.
            <button
              type="button"
              className="home-remix-more"
              data-testid="home-remix-more-discover"
              onClick={onDiscover}
            >
              {t('chrome.empty.home.discover')}
            </button>
          ) : null}
        </header>
      )}
      <ul
        className="home-remix-grid"
        aria-label={t('chrome.empty.home.remixAria')}
      >
        {(embed ? feed : homeItems ?? []).map((item) => (
          <CatalogCard
            key={'feedKey' in item ? item.feedKey : item.replayId}
            item={
              'source' in item
                ? item
                : { ...item, source: 'promo' as const, feedKey: `home:${item.replayId}` }
            }
            locale={locale === 'en' ? 'en' : 'zh-CN'}
            same={same}
            onSame={onSame}
          />
        ))}
        {embed ? (
          <li className="home-remix-sentinel">
            <button type="button" className="home-remix-more" disabled={busy} onClick={appendMore}>
              {busy ? t('chrome.createGuide.picker.ideaLoading') : t('chrome.empty.home.generateMore')}
            </button>
            {failure ? (
              <span role="status">
                {failure === 'provider' ? t('chrome.empty.home.aiUnavailable') : t('chrome.createGuide.picker.ideaFailed')}
              </span>
            ) : null}
          </li>
        ) : null}
      </ul>
      {embed && feedPointsBlock ? (
        <PointsGateNotice snapshot={feedPointsBlock} appId={null} onGoSettings={onGoSettings} />
      ) : null}
    </div>
  )
}
