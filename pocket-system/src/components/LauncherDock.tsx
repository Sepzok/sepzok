import { useEffect, useRef, useState, useSyncExternalStore, type PointerEvent as ReactPointerEvent } from 'react'
import { AppIconBadge } from './AppIconBadge'
import { HomeDeviceMenu, useHostNodeSurface } from '../lib/hostNodeSurfaces.ts'
import { VoiceHoldCue } from './VoiceHoldCue'
import { useT } from '../lib/i18n/react'
import {
  clearDockHoldHeard,
  publishDockHoldHeard,
  readDockHoldHeard,
  subscribeDockHoldHeard,
} from '../lib/launcher/dockHoldHeard.ts'
import {
  isLiveChatModelDisplayEnabled,
  subscribeLiveChatModelDisplay,
} from '../lib/llm/liveChatModelDisplay.ts'
import { resolveLiveChatModelLabelFromHost } from '../lib/voiceChat/model.ts'
import {
  DESKTOP_HOME_DOCK_SLOT,
  LAUNCHER_DOCK_SLOTS,
  launcherDockSlotLabel,
  type LauncherDockSlot,
  type LauncherDockSlotId,
} from '../lib/launcher/dockSlots.ts'
import {
  readHomeDeviceDock,
  subscribeHomeDeviceDock,
} from '../lib/home/homeDeviceDock.ts'
import { eatFollowingClick } from '../lib/eatFollowingClick.ts'
import {
  armDictationHold,
  beginDictationPress,
  dictationHoldFingerOf,
  dictationHoldShouldTrackFinger,
  endDictationPress,
  isDictationHoldRelease,
  isDictationShortTap,
  type DictationPress,
} from '../lib/launcher/dictationGesture.ts'
import {
  endDockHoldSession,
  isDockHoldSessionOpen,
  startDockHoldSession,
} from '../lib/launcher/dockHoldSession.ts'
import {
  readHomeManage,
  subscribeHomeManage,
} from '../lib/library/homeManage.ts'

export function LauncherDock({
  settingsBadge,
  onOpenSlot,
  showHome = false,
  activeShellTab = null,
}: {
  settingsBadge?: boolean
  /** Mac desktop: prepend home before the phone five. */
  showHome?: boolean
  /** Current host shell tab for aria-current (matches data-shell-tab). */
  activeShellTab?: string | null
  onOpenSlot: (id: Exclude<LauncherDockSlotId, 'dictation' | 'devices'>) => void
}) {
  const t = useT()
  const pressRef = useRef<DictationPress>(beginDictationPress())
  const fingerRef = useRef({ x: 0, y: 0 })
  const [holdCue, setHoldCue] = useState<{ x: number; y: number } | null>(null)
  const [projectMenu, setProjectMenu] = useState(false)
  const projectWrapRef = useRef<HTMLDivElement>(null)
  const heard = useSyncExternalStore(
    subscribeDockHoldHeard,
    readDockHoldHeard,
    readDockHoldHeard,
  )
  const showLiveModel = useSyncExternalStore(
    subscribeLiveChatModelDisplay,
    isLiveChatModelDisplayEnabled,
    () => false,
  )
  const deviceDock = useSyncExternalStore(
    subscribeHomeDeviceDock,
    readHomeDeviceDock,
    () => null,
  )
  const deviceMenu = useHostNodeSurface('HomeDeviceMenu')
  const homeManage = useSyncExternalStore(
    subscribeHomeManage,
    readHomeManage,
    () => false,
  )
  const slots: readonly LauncherDockSlot[] = showHome
    ? [DESKTOP_HOME_DOCK_SLOT, ...LAUNCHER_DOCK_SLOTS]
    : LAUNCHER_DOCK_SLOTS
  const colCount = slots.length + (deviceDock && deviceMenu ? 1 : 0)
  const resolvedShellTab = homeManage ? 'library' : activeShellTab

  useEffect(() => {
    if (!projectMenu) return
    const onDoc = (event: PointerEvent) => {
      const target = event.target
      if (target instanceof Node && projectWrapRef.current?.contains(target)) return
      setProjectMenu(false)
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setProjectMenu(false)
    }
    document.addEventListener('pointerdown', onDoc)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onDoc)
      document.removeEventListener('keydown', onKey)
    }
  }, [projectMenu])

  const showDictationHint = () => {
    publishDockHoldHeard({
      userText: t('voiceChat.hold.empty'),
      assistantText: t('voiceChat.hold.tapHint'),
      recognizing: false,
      active: true,
    })
    window.setTimeout(() => {
      if (isDockHoldSessionOpen()) return
      clearDockHoldHeard()
    }, 1600)
  }

  const onDictationPointerDown = (event: ReactPointerEvent) => {
    if (event.button !== 0) return
    fingerRef.current = dictationHoldFingerOf(event)
    pressRef.current = beginDictationPress()
    const holdTimer = window.setTimeout(() => {
      pressRef.current = armDictationHold()
      eatFollowingClick()
      setHoldCue(fingerRef.current)
      clearDockHoldHeard()
      startDockHoldSession()
    }, 280)
    const onMove = (ev: PointerEvent) => {
      fingerRef.current = dictationHoldFingerOf(ev)
      if (dictationHoldShouldTrackFinger(pressRef.current)) {
        setHoldCue(fingerRef.current)
      }
    }
    const detach = () => {
      window.clearTimeout(holdTimer)
      window.removeEventListener('pointermove', onMove, true)
      window.removeEventListener('pointerup', onUp, true)
      window.removeEventListener('pointercancel', onCancel, true)
    }
    const finishHold = () => {
      setHoldCue(null)
      endDockHoldSession()
      eatFollowingClick()
    }
    const onUp = () => {
      detach()
      pressRef.current = endDictationPress(pressRef.current)
      if (isDictationHoldRelease(pressRef.current)) {
        finishHold()
      } else if (isDictationShortTap(pressRef.current)) {
        showDictationHint()
        eatFollowingClick()
      }
    }
    const onCancel = () => {
      detach()
      pressRef.current = endDictationPress(pressRef.current)
      if (isDictationHoldRelease(pressRef.current)) {
        finishHold()
      }
    }
    window.addEventListener('pointermove', onMove, true)
    window.addEventListener('pointerup', onUp, true)
    window.addEventListener('pointercancel', onCancel, true)
  }

  const renderSlot = (slot: LauncherDockSlot) => {
    const current =
      resolvedShellTab != null && slot.shellTab === resolvedShellTab
        ? ('page' as const)
        : undefined

    if (slot.id === 'dictation') {
      const label = launcherDockSlotLabel(slot)
      return (
        <button
          key={slot.id}
          type="button"
          className="launcher-dock-slot"
          data-guide-target={slot.guideTarget}
          data-shell-tab={slot.shellTab}
          aria-current={current}
          aria-label={label}
          onPointerDown={onDictationPointerDown}
          onClick={(event) => {
            // Keyboard Enter/Space synthesize click; pointer hold is separate.
            if (event.detail !== 0) return
            showDictationHint()
          }}
          onKeyDown={(event) => {
            if (event.key !== 'Enter' && event.key !== ' ') return
            event.preventDefault()
            showDictationHint()
          }}
          onContextMenu={(event) => event.preventDefault()}
        >
          <span className="launcher-dock-icon-wrap">
            <AppIconBadge
              icon={slot.icon}
              name={label}
              size={36}
              label={label}
              glass
              forceGlass
            />
          </span>
          <span className="launcher-dock-label">{label}</span>
        </button>
      )
    }

    const label = launcherDockSlotLabel(slot)
    if (slot.id === 'project') {
      return (
        <div key={slot.id} ref={projectWrapRef} className="launcher-dock-slot-wrap">
          <button
            type="button"
            className="launcher-dock-slot"
            data-guide-target={slot.guideTarget}
            data-shell-tab={slot.shellTab}
            data-testid="dock-project"
            aria-haspopup="menu"
            aria-expanded={projectMenu}
            aria-current={current}
            aria-label={label}
            onClick={() => setProjectMenu((open) => !open)}
          >
            <span className="launcher-dock-icon-wrap">
              <AppIconBadge
                icon={slot.icon}
                name={label}
                size={36}
                label={label}
                glass
                forceGlass
              />
            </span>
            <span className="launcher-dock-label">{label}</span>
          </button>
          {projectMenu ? (
            <div
              className="launcher-dock-menu"
              role="menu"
              data-testid="dock-project-menu"
            >
              <button
                type="button"
                role="menuitem"
                className="launcher-dock-menu-item"
                onClick={() => {
                  setProjectMenu(false)
                  onOpenSlot('project')
                }}
              >
                {t('chrome.dock.project')}
              </button>
              <button
                type="button"
                role="menuitem"
                className="launcher-dock-menu-item"
                data-testid="dock-manage-apps"
                onClick={() => {
                  setProjectMenu(false)
                  onOpenSlot('manage')
                }}
              >
                {t('chrome.dock.manageApps')}
              </button>
            </div>
          ) : null}
        </div>
      )
    }
    const showBadge = settingsBadge && slot.id === 'settings'
    return (
      <button
        key={slot.id}
        type="button"
        className={`launcher-dock-slot${showBadge ? ' has-badge' : ''}`}
        data-guide-target={slot.guideTarget}
        data-shell-tab={slot.shellTab}
        aria-current={current}
        aria-label={
          showBadge ? t('chrome.nav.settingsUpdateAvailable', { label }) : label
        }
        onClick={() => {
          if (slot.id === 'dictation' || slot.id === 'devices') return
          onOpenSlot(slot.id)
        }}
      >
        <span className="launcher-dock-icon-wrap">
          <AppIconBadge
            icon={slot.icon}
            name={label}
            size={36}
            label={label}
            glass
            forceGlass
          />
          {showBadge ? <span className="bottom-tab-dot" aria-hidden /> : null}
        </span>
        <span className="launcher-dock-label">{label}</span>
      </button>
    )
  }

  return (
    <>
      <nav
        className={`launcher-dock${showHome ? ' launcher-dock--with-home' : ''}${
          deviceDock && deviceMenu ? ' launcher-dock--with-device' : ''
        }`}
        style={{ ['--launcher-dock-cols' as string]: String(colCount) }}
        aria-label={t('chrome.nav.main')}
        data-testid={showHome ? 'mac-desktop-dock' : undefined}
      >
        {slots.map(renderSlot)}
        {deviceDock && deviceMenu ? (
          <HomeDeviceMenu
            placement="dock"
            rows={deviceDock.rows}
            currentId={deviceDock.currentId}
            onSelect={deviceDock.onSelect}
            onRemove={deviceDock.onRemove}
            pendingProposalCount={deviceDock.pendingProposalCount}
            onOpenProposalInbox={deviceDock.onOpenProposalInbox}
          />
        ) : null}
        {holdCue || heard.active ? (
          <VoiceHoldCue
            finger={holdCue ?? fingerRef.current}
            assistantText={
              heard.assistantText || t('voiceChat.hold.listen')
            }
            userText={
              heard.userText || t('voiceChat.hold.empty')
            }
            modelLabel={
              showLiveModel ? resolveLiveChatModelLabelFromHost() : ''
            }
            listening={Boolean(holdCue) || heard.recognizing}
            recognizing={heard.recognizing}
          />
        ) : null}
      </nav>
    </>
  )
}
