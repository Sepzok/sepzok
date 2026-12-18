import { useT } from '../../../../src/lib/i18n/react'
import type { PeerSpaceSurface } from '../../../../src/lib/mineBridge.ts'
import { currentHostOrigin, PEER_FRAME_REFERRER_POLICY, PEER_FRAME_SANDBOX, peerFrameLoadedHostPage, peerFrameUrl } from '../../../../src/lib/mineBridge.ts'
import { PeerRemoteSurfaceView } from './PeerRemoteSurfaceView.tsx'

type Props = {
  surface: PeerSpaceSurface
  onBack: () => void
}

/** Session Views 运行席: peer webpage, remote host-rpc panel, or empty. */
export function PeerSpaceSurfaceView({ surface, onBack }: Props) {
  const t = useT()
  const frameUrl = peerFrameUrl(surface.url, currentHostOrigin())
  const hasUrl = frameUrl !== null
  const isRemote = surface.kind === 'remote' && Boolean(surface.slot)
  const isUnavailable = surface.kind === 'unavailable'

  return (
    <div
      className="peer-space-surface"
      data-testid="peer-space-surface"
      data-kind={surface.kind}
    >
      <header className="peer-space-surface-bar">
        <button
          type="button"
          className="intl-first-setup-skip"
          data-testid="peer-space-surface-back"
          onClick={onBack}
        >
          {t('chrome.home.menuBack')}
        </button>
        <h1 className="peer-space-surface-title">{surface.title}</h1>
      </header>
      {isRemote ? (
        <PeerRemoteSurfaceView surface={surface} />
      ) : hasUrl ? (
        <iframe
          className="peer-space-surface-frame"
          data-testid="peer-space-surface-frame"
          title={surface.title}
          src={frameUrl}
          sandbox={PEER_FRAME_SANDBOX}
          referrerPolicy={PEER_FRAME_REFERRER_POLICY}
          onLoad={(event) => {
            const frame = event.currentTarget
            let loc: { href?: string; origin?: string } | null = null
            try {
              loc = frame.contentWindow?.location ?? null
            } catch {
              return
            }
            if (!peerFrameLoadedHostPage(loc, currentHostOrigin())) return
            frame.setAttribute(
              'sandbox',
              'allow-scripts allow-forms allow-popups',
            )
            frame.src = 'about:blank'
          }}
        />
      ) : (
        <p
          className="peer-space-surface-empty"
          data-testid="peer-space-surface-empty"
        >
          {isUnavailable
            ? t('chrome.home.peerSurfaceDesktopOnly')
            : t('chrome.home.peerSurfaceNoPage')}
        </p>
      )}
    </div>
  )
}
