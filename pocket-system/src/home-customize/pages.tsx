import { aiGuidance } from '../lib/firstRun/aiGuidance.ts'
/**
 * Faces and foots of the home customization conversation. Each one is a
 * companion page body / foot registered by this package; they read the shared
 * session and never the sheet that shows them.
 */
import { Button } from '../components/Button'
import {
  HostChatComposer,
  type HostChatSendPayload,
} from '../components/HostChatThreadFrame.tsx'
import { Notice } from '../components/Notice'
import { PointsGateNotice } from '../components/PointsGateNotice.tsx'
import { isUserQuotaSoftMessage } from '../lib/diagnostics/userFacingError'
import { useT } from '../lib/i18n/react'
import { useHomeCustomize } from './useHomeCustomize.ts'
import {
  discardHomeCustomizePlan,
  getHomeCustomizeHost,
  runHomeCustomizeQuick,
  applyHomeCustomizeSelected,
  sendHomeCustomizeMessage,
  setHomeCustomizeInput,
  toggleHomeCustomizeMutation,
} from '../lib/homeCustomize/session.ts'
import {
  formatMetaPatchSummary,
  mutationKey,
  summarizeMutations,
  type LibraryMutation,
} from '../lib/libraryAssistant/mutations'
import '../components/root-host-chat-composer.css'

function planItemLabel(
  m: LibraryMutation,
  name: string,
  t: (key: string, params?: Record<string, string | number>) => string,
): string {
  if (m.op === 'set_category') {
    return t('library.assistant.planItem.category', {
      name,
      category: m.category,
    })
  }
  if (m.op === 'set_meta') {
    return t('library.assistant.planItem.meta', {
      name,
      detail: formatMetaPatchSummary(m.patch),
    })
  }
  if (m.op === 'set_icon') {
    if (m.clear) return t('library.assistant.planItem.iconClear', { name })
    return t('library.assistant.planItem.icon', {
      name,
      iconId: m.iconId || '',
    })
  }
  if (m.op === 'archive') return t('library.assistant.planItem.archive', { name })
  return t('library.assistant.planItem.restore', { name })
}

export function HomeCustomizeChatFace() {
  const t = useT()
  const s = useHomeCustomize()
  const host = getHomeCustomizeHost()
  if (!host) return null
  if (!host.hasKey) {
    const guide = aiGuidance()
    return (
      <div className="library-assistant-empty">
        <p>{t(guide.page === 'online-account' ? 'chrome.channelGuide.organizeLogin' : guide.body)}</p>
        <Button variant="primary" onClick={() => host.onGoSettings(guide.page)}>
          {t(guide.action)}
        </Button>
      </div>
    )
  }
  return (
    <div className="library-assistant-face library-assistant-face-chat">
      <div className="library-assistant-quick">
        <Button
          size="sm"
          disabled={s.busy}
          onClick={() => runHomeCustomizeQuick('classify')}
        >
          {t('library.assistant.quickClassify')}
        </Button>
        <Button
          size="sm"
          disabled={s.busy}
          onClick={() => runHomeCustomizeQuick('oneshot')}
        >
          {t('library.assistant.quickOneshot')}
        </Button>
      </div>

      <div
        className={`library-assistant-chat${
          s.lines.length === 0 && !s.status ? ' is-empty' : ''
        }`}
        aria-live="polite"
      >
        {s.lines.length === 0 ? (
          <p className="library-assistant-hint">{t('library.assistant.hint')}</p>
        ) : (
          s.lines.map((line, i) => (
            <div
              key={`${line.role}-${i}`}
              className={`library-assistant-line is-${line.role}`}
            >
              {line.images?.length ? (
                <div className="library-assistant-line-thumbs">
                  {line.images.map((img) => (
                    <img
                      key={img.id}
                      src={img.dataUrl}
                      alt=""
                      className="library-assistant-line-thumb"
                    />
                  ))}
                </div>
              ) : null}
              {line.content}
            </div>
          ))
        )}
        {s.status ? (
          <div className="library-assistant-line is-status">{s.status}</div>
        ) : null}
      </div>
    </div>
  )
}

export function HomeCustomizePlanFace() {
  const t = useT()
  const s = useHomeCustomize()
  const host = getHomeCustomizeHost()
  const plan = s.plan
  if (!host || !plan || plan.mutations.length === 0) return null
  const appName = (id: string) =>
    host.apps.find((a) => a.id === id)?.name || id.slice(0, 8)
  return (
    <div className="library-assistant-face library-assistant-face-plan">
      <div className="library-assistant-plan">
        <div className="library-assistant-plan-head">
          <strong>{t('library.assistant.pending')}</strong>
          <span>{summarizeMutations(plan.mutations)}</span>
        </div>
        {plan.rationale ? (
          <p className="library-assistant-rationale">{plan.rationale}</p>
        ) : null}
        <ul className="library-assistant-plan-list">
          {plan.mutations.map((m) => {
            const key = mutationKey(m)
            const on = s.selected.has(key)
            return (
              <li key={key}>
                <button
                  type="button"
                  className={`library-assistant-check-btn${on ? ' is-on' : ''}`}
                  aria-pressed={on}
                  onClick={() => toggleHomeCustomizeMutation(key)}
                >
                  <span className="library-assistant-check-mark" aria-hidden>
                    {on ? '✓' : ''}
                  </span>
                  <span>{planItemLabel(m, appName(m.id), t)}</span>
                </button>
              </li>
            )
          })}
        </ul>
      </div>
    </div>
  )
}

function Notices() {
  const s = useHomeCustomize()
  const host = getHomeCustomizeHost()
  const goSettings = (page: string) => {
    if (page === 'online-account' || page === 'ai' || page === 'ai-ondevice') host?.onGoSettings(page)
    else host?.onGoSettings()
  }
  return (
    <>
      {s.pointsGate &&
      s.pointsGate.state !== 'ok' &&
      s.pointsGate.state !== 'unknown' ? (
        <PointsGateNotice
          snapshot={s.pointsGate}
          appId={null}
          onGoSettings={goSettings}
        />
      ) : null}
      {s.error && isUserQuotaSoftMessage(s.error) && !s.pointsGate ? (
        <PointsGateNotice message={s.error} appId={null} onGoSettings={goSettings} />
      ) : s.error ? (
        <Notice tone="error" sticky>
          {s.error}
        </Notice>
      ) : null}
    </>
  )
}

export function HomeCustomizeChatFoot() {
  const s = useHomeCustomize()
  const host = getHomeCustomizeHost()
  if (!host?.hasKey) return null
  const onSend = (payload: HostChatSendPayload) => {
    sendHomeCustomizeMessage(payload.text.trim(), payload.images)
  }
  return (
    <>
      <Notices />
      {/* Same sheet composer chrome as HostChatContextSheet / RootHostChatComposer. */}
      <div className="root-host-chat root-host-chat--sheet library-assistant-compose">
        <HostChatComposer
          draft={s.input}
          busy={s.busy}
          onDraft={setHomeCustomizeInput}
          onSend={onSend}
          onOpenSpeechSettings={host.onOpenSpeechSettings}
        />
      </div>
    </>
  )
}

export function HomeCustomizePlanFoot() {
  const t = useT()
  const s = useHomeCustomize()
  if (!s.plan || s.plan.mutations.length === 0) return null
  return (
    <>
      <Notices />
      <div className="library-assistant-plan-actions">
        <Button
          size="sm"
          variant="ghost"
          disabled={s.busy}
          onClick={discardHomeCustomizePlan}
        >
          {t('library.assistant.discard')}
        </Button>
        <Button
          size="sm"
          variant="primary"
          disabled={s.busy || s.selected.size === 0}
          onClick={() => void applyHomeCustomizeSelected()}
        >
          {t('library.assistant.applySelected')}
        </Button>
      </div>
    </>
  )
}
