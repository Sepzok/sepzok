import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import {
  allocPointsGateNoticeLayerId,
  isPointsGateNoticeLayerActive,
  resetPointsGateNoticeLayerForTest,
  setPointsGateNoticeLayerVisible,
} from '../lib/cloud/pointsGateNoticeLayer.ts'

const here = dirname(fileURLToPath(import.meta.url))
const root = join(here, '..', '..')
const readSrc = (rel: string) => readFileSync(join(root, rel), 'utf8')

const notice = readSrc('src/components/PointsGateNotice.tsx')
const css = readSrc('src/styles/points-gate-notice.css')
const composer = readSrc('src/components/StudioComposer.tsx')
const previewStage = readSrc('src/views/studio/view/useStudioPreviewStage.tsx')
const libraryPanel = readSrc('src/home-customize/pages.tsx')
const studioView = readSrc('src/views/StudioView.tsx')
const studioProps = readSrc('src/views/studio/StudioViewProps.ts')
const createGate = readSrc('src/views/studio/view/useStudioCreatePointsGate.tsx')
const ideaCascade = readSrc('src/views/studio/view/ideaScopeCascade.tsx')
const appRouter = readSrc('src/app/AppRouter.tsx')
const studioZh = readSrc('src/lib/i18n/locales/zh-CN/studio.ts')
const studioEn = readSrc('src/lib/i18n/locales/en/studio.ts')

describe('PointsGateNotice', () => {
  it('renders nothing for ok and unknown states', () => {
    assert.match(notice, /gateSnapshot\.state === 'ok'/)
    assert.match(notice, /gateSnapshot\.state === 'unknown'/)
    assert.match(notice, /return null/)
  })

  it('uses status role without exclamation icon', () => {
    assert.match(notice, /role="status"/)
    assert.doesNotMatch(notice, /<Notice/)
    assert.doesNotMatch(notice, /exclamation|is-error/i)
  })

  it('shows primary getPoints for exhausted action', () => {
    assert.match(notice, /action === 'getPoints'/)
    assert.match(notice, /data-testid="points-gate-primary"/)
    assert.match(notice, /studio\.points\.open/)
  })

  it('does not offer a Discover leave path from the quota notice', () => {
    assert.doesNotMatch(notice, /onGoDiscover/)
    assert.doesNotMatch(notice, /points-gate-discover/)
    assert.doesNotMatch(notice, /pointsGate\.discover/)
    assert.doesNotMatch(css, /points-gate-notice-hint/)
    assert.doesNotMatch(css, /points-gate-notice-secondary/)
    assert.doesNotMatch(studioView, /onGoDiscover/)
    assert.doesNotMatch(studioProps, /onGoDiscover/)
    assert.doesNotMatch(createGate, /onGoDiscover/)
    assert.doesNotMatch(ideaCascade, /onGoDiscover/)
    assert.doesNotMatch(appRouter, /onGoDiscover/)
    assert.doesNotMatch(studioZh, /pointsGate\.discover/)
    assert.doesNotMatch(studioEn, /pointsGate\.discover/)
  })

  it('refreshes points gate after top-up sheet closes', () => {
    assert.match(notice, /refreshPointsGate/)
    assert.match(notice, /QuotaTopUpSheet/)
  })

  it('dismisses via shared module and close control', () => {
    assert.match(notice, /pointsGateNoticeDismiss/)
    assert.match(notice, /dismissPointsGateNotice/)
    assert.match(notice, /isPointsGateNoticeDismissed/)
    assert.match(notice, /data-testid="points-gate-close"/)
    assert.match(notice, /chrome\.common\.close/)
    assert.match(notice, /subscribePointsGateNoticeDismiss/)
  })

  it('portals to fixed host with safe-top and hides while top-up is open', () => {
    assert.match(notice, /createPortal/)
    assert.match(notice, /getPointsGateNoticePortalRoot/)
    assert.match(notice, /pointsGateNoticeLayer/)
    assert.match(notice, /!topUpOpen/)
    assert.match(css, /\.points-gate-notice-host\s*\{[^}]*position:\s*fixed/s)
    assert.match(css, /--safe-top,\s*env\(safe-area-inset-top/)
    assert.match(css, /z-index:\s*93/)
    assert.match(css, /pointer-events:\s*none/)
    assert.match(css, /prefers-reduced-motion:\s*reduce/)
  })

  it('close control is an icon button with stable action button classes', () => {
    assert.match(notice, /<span aria-hidden="true">×<\/span>/)
    assert.match(notice, /points-gate-notice-primary/)
    assert.match(css, /\.points-gate-notice-primary[^}]*min-width/)
  })

  it('supports message-driven quota errors', () => {
    assert.match(notice, /message\?: string/)
    assert.match(notice, /messageDismissed/)
    assert.match(notice, /quota_error/)
  })

  it('does not keep quota soft errors in in-flow Notice', () => {
    const composerNotice =
      composer.match(/<Notice tone="error" compact sticky>[\s\S]*?<\/Notice>/)?.[0] ?? ''
    assert.doesNotMatch(composerNotice, /isUserQuotaSoftMessage/)
    assert.match(composer, /PointsGateNotice message=\{composerError\}/)
    const previewNotice =
      previewStage.match(/<Notice tone="error">[\s\S]*?<\/Notice>/)?.[0] ?? ''
    assert.doesNotMatch(previewNotice, /isUserQuotaSoftMessage/)
    assert.match(previewStage, /PointsGateNotice message=\{error\}/)
    const libraryNotice =
      libraryPanel.match(/<Notice tone="error" sticky>[\s\S]*?<\/Notice>/)?.[0] ?? ''
    assert.doesNotMatch(libraryNotice, /isUserQuotaSoftMessage/)
    assert.match(libraryPanel, /PointsGateNotice message=\{s\.error\}/)
  })
})

describe('pointsGateNoticeLayer dedupe', () => {
  it('shows only the last mounted visible registration', () => {
    resetPointsGateNoticeLayerForTest()
    const first = allocPointsGateNoticeLayerId()
    const second = allocPointsGateNoticeLayerId()
    setPointsGateNoticeLayerVisible(first, 'gate:low:getPoints', true)
    setPointsGateNoticeLayerVisible(second, 'gate:exhausted:getPoints', true)
    assert.equal(isPointsGateNoticeLayerActive(first), false)
    assert.equal(isPointsGateNoticeLayerActive(second), true)
    setPointsGateNoticeLayerVisible(second, 'gate:exhausted:getPoints', false)
    assert.equal(isPointsGateNoticeLayerActive(first), true)
    resetPointsGateNoticeLayerForTest()
  })
})