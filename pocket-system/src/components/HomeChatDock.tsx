import { observeHostLayout } from '../lib/ui/observeHostLayout.ts'
import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type KeyboardEvent,
  type ReactNode,
} from 'react'
import {
  BrowseCategoryIcon,
  MoreDotsIcon,
  PlusIcon,
  ScanQrIcon,
  SearchIcon,
} from './icons'
import { ComposerCameraIcon } from './composer/ComposerIcons'
import { HostToast } from './HostToast'
import { recordAndKeepMessage } from '../lib/diagnostics/userFacingError.ts'
import { pulseHostUi } from '../lib/hostUiLane.ts'
import { normalizeLibrarySearchQuery } from '../lib/library/search.ts'
import { useT } from '../lib/i18n/react'
import { publishHomeChatDockSlot } from '../lib/mobile/homeChatDockSlot.ts'
import { takeHomeChatPhoto } from '../lib/mobile/homeChatCamera.ts'
import { mediaEntryOn } from '../lib/composer/composerEntries.ts'
import { subscribeHostPlugins } from '../lib/capability/context.ts'
import { pushOverlayBack } from '../lib/overlayBack.ts'

const HOME_CHAT_ROOT_PLACEHOLDER_KEYS = [
  'chrome.home.messageInput',
  'chrome.home.messageOrHoldToTalk',
] as const
void HOME_CHAT_ROOT_PLACEHOLDER_KEYS
import {
  readMobileInfoChrome,
  subscribeMobileInfoChrome,
} from '../lib/mobile/mobileInfoChrome.ts'
import { focusMenuItem } from './focusMenuItem.ts'

export type HomeChatDockProps = {
  /** Enter in-place home manage (not the library page). */
  onEnterHomeManage?: () => void
  /** Start a blank light-app create (Studio). */
  onCreateApp?: () => void
  onDiscover?: () => void
  onScan?: () => Promise<void>
  /** Open the home conversation (camera hands its photo over to it). */
  onOpenChat?: () => void
  /** Enter Session Views seats from home (replaces library-page enter). */
  appMenuOpen?: boolean
  searchOpen: boolean
  onSearchOpenChange: (open: boolean) => void
  searchQuery: string
  onSearchQueryChange: (value: string) => void
  categoryBrowse: boolean
  onCategoryBrowseChange: (on: boolean) => void
  /** Page dots or other chrome above the composer row. */
  dots?: ReactNode
  /** Hide 「管理应用」 while already managing. */
  hideManageApps?: boolean
  /**
   * Manage-mode organize assistant on the input row (phone only).
   * When set, the composer slot is replaced by this control.
   */
  onOrganizeApps?: () => void
}

/**
 * Mobile home bottom bar: options menu plus layout slot for the root composer.
 * Search replaces the chat row (glass field + cancel); composer slot unpublished.
 */
export function HomeChatDock({
  onEnterHomeManage,
  onCreateApp,
  onDiscover,
  onScan,
  onOpenChat,
  appMenuOpen = false,
  searchOpen,
  onSearchOpenChange,
  searchQuery,
  onSearchQueryChange,
  categoryBrowse,
  onCategoryBrowseChange,
  dots,
  hideManageApps = false,
  onOrganizeApps,
}: HomeChatDockProps) {
  const t = useT()
  const [menuRequested, setMenuOpen] = useState(false)
  const [scanBusy, setScanBusy] = useState(false)
  const [scanError, setScanError] = useState('')
  const [cameraBusy, setCameraBusy] = useState(false)
  const cameraInputRef = useRef<HTMLInputElement>(null)
  // Photo goes through the host file plugin; no plugin, no camera button.
  const cameraOn = useSyncExternalStore(
    subscribeHostPlugins,
    mediaEntryOn,
    () => false,
  )
  const menuRef = useRef<HTMLDivElement>(null)
  const menuId = useId()
  const openAtEnd = useRef(false)
  const optionsBtnRef = useRef<HTMLButtonElement>(null)
  const searchInputRef = useRef<HTMLInputElement>(null)
  const slotRef = useRef<HTMLDivElement>(null)
  const hasQuery = Boolean(normalizeLibrarySearchQuery(searchQuery))
  const infoChrome = useSyncExternalStore(
    subscribeMobileInfoChrome,
    readMobileInfoChrome,
    () => null,
  )

  const canManage = onEnterHomeManage && !hideManageApps
  const appActions = Boolean(canManage || onCreateApp)
  const otherActions = Boolean(onDiscover || onScan)
  const hasOptions = Boolean(appActions || otherActions || infoChrome)
  const menuOpen = menuRequested && hasOptions

  useLayoutEffect(() => {
    if (!hasOptions) setMenuOpen(false)
  }, [hasOptions])

  useLayoutEffect(() => {
    // The fixed root composer otherwise intercepts taps through the app menu.
    if (searchOpen || onOrganizeApps || appMenuOpen) {
      publishHomeChatDockSlot(null)
      return
    }
    const el = slotRef.current
    if (!el) {
      publishHomeChatDockSlot(null)
      return
    }
    const push = () => publishHomeChatDockSlot(el.getBoundingClientRect())
    push()
    // Safe area changes can move the slot without resizing it.
    const stopLayout = observeHostLayout(push)
    const ro = new ResizeObserver(push)
    ro.observe(el)
    window.addEventListener('scroll', push, { passive: true })
    window.visualViewport?.addEventListener('resize', push)
    return () => {
      ro.disconnect()
      stopLayout()
      window.removeEventListener('scroll', push)
      window.visualViewport?.removeEventListener('resize', push)
      publishHomeChatDockSlot(null)
    }
  }, [searchOpen, onOrganizeApps, appMenuOpen])

  useLayoutEffect(() => {
    const menu = menuRef.current
    if (!menuOpen || !menu) return
    // The dock may sit above the keyboard or inside a phone preview.
    const fitMenu = () => {
      const space = menu.getBoundingClientRect().bottom - (window.visualViewport?.offsetTop ?? 0)
      menu.style.setProperty('--menu-space', `${space}px`)
    }
    fitMenu()
    focusMenuItem(menu, openAtEnd.current ? 'End' : 'Home')
    const stopLayout = observeHostLayout(fitMenu)
    window.visualViewport?.addEventListener('resize', fitMenu)
    return () => {
      stopLayout()
      window.visualViewport?.removeEventListener('resize', fitMenu)
    }
  }, [menuOpen])

  useEffect(() => {
    if (!menuOpen) return
    const onDoc = (e: PointerEvent) => {
      const target = e.target
      if (!(target instanceof Node)) return
      if (menuRef.current?.contains(target)) return
      if (optionsBtnRef.current?.contains(target)) return
      setMenuOpen(false)
    }
    document.addEventListener('pointerdown', onDoc)
    const unback = pushOverlayBack(
      () => {
        setMenuOpen(false)
        optionsBtnRef.current?.focus()
        return true
      },
      'home-chat-options',
      { occludeNativePreview: false },
    )
    return () => {
      document.removeEventListener('pointerdown', onDoc)
      unback()
    }
  }, [menuOpen])

  useLayoutEffect(() => {
    if (!searchOpen) return
    setMenuOpen(false)
    searchInputRef.current?.focus({ preventScroll: true })
  }, [searchOpen])

  const setSearchQuery = (value: string) => {
    pulseHostUi('home_search')
    onSearchQueryChange(value)
  }

  const takePhoto = () => {
    const input = cameraInputRef.current
    if (!input || cameraBusy) return
    pulseHostUi('home_chat_camera')
    setCameraBusy(true)
    setScanError('')
    void takeHomeChatPhoto(input)
      .then((joined) => {
        if (joined) onOpenChat?.()
      })
      .catch((err) => {
        setScanError(
          recordAndKeepMessage(err, t('chrome.home.cameraUnknown'), {
            kind: 'host',
            tags: ['home', 'camera'],
          }),
        )
      })
      .finally(() => setCameraBusy(false))
  }

  const runOption = (fn: () => void) => {
    pulseHostUi('home_chat_options')
    setMenuOpen(false)
    fn()
  }

  const handleMenuKey = (event: KeyboardEvent<HTMLDivElement>) => {
    const { key } = event
    if (menuOpen && key === 'Tab') {
      setMenuOpen(false)
      return
    }
    if (menuOpen && key === 'Escape') {
      event.preventDefault()
      event.stopPropagation()
      setMenuOpen(false)
      optionsBtnRef.current?.focus()
      return
    }
    const arrow = key === 'ArrowDown' || key === 'ArrowUp'
    const jump = menuOpen && (key === 'Home' || key === 'End')
    if (!arrow && !jump) return
    event.preventDefault()
    event.stopPropagation()
    if (menuRef.current) {
      focusMenuItem(menuRef.current, key)
    } else {
      pulseHostUi('home_chat_options')
      openAtEnd.current = key === 'ArrowUp'
      setMenuOpen(true)
    }
  }

  return (
    <div
      className="home-chat-dock"
      data-testid="home-chat-dock"
      data-search-open={searchOpen ? 'true' : undefined}
    >
      {dots ? <div className="home-chat-dock-dots">{dots}</div> : null}
      {searchOpen ? (
        <div
          className="home-chat-dock-search-tools"
          role="group"
          aria-label={t('chrome.home.searchAria')}
          data-testid="home-chat-dock-search-tools"
          onKeyDown={(event) => {
            if (event.key !== 'Escape' || event.nativeEvent.isComposing) return
            event.preventDefault()
            event.stopPropagation()
            if (hasQuery) {
              setSearchQuery('')
              searchInputRef.current?.focus()
            } else {
              onSearchOpenChange(false)
            }
          }}
        >
          <div
            className="home-chat-dock-search-row"
            data-testid="home-chat-dock-search-row"
          >
            <div
              className="home-chat-dock-search"
              data-testid="home-chat-dock-search-field"
            >
              <span className="home-chat-dock-search-lead" aria-hidden>
                <SearchIcon size={18} />
              </span>
              <input
                ref={searchInputRef}
                className="home-chat-dock-search-input"
                data-testid="home-chat-dock-search-input"
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                placeholder={t('chrome.home.search')}
                aria-label={t('chrome.home.searchAria')}
                autoComplete="off"
                autoCorrect="off"
                spellCheck={false}
                inputMode="search"
              />
              {hasQuery ? (
                <button
                  type="button"
                  className="home-chat-dock-search-clear"
                  aria-label={t('chrome.home.searchClear')}
                  onClick={() => {
                    setSearchQuery('')
                    searchInputRef.current?.focus()
                  }}
                >
                  <svg
                    viewBox="0 0 24 24"
                    width="16"
                    height="16"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                    aria-hidden
                  >
                    <path d="M7 7l10 10M17 7 7 17" />
                  </svg>
                </button>
              ) : null}
            </div>
            <button
              type="button"
              className="home-chat-dock-search-cancel"
              data-testid="home-chat-dock-search-cancel"
              onClick={() => onSearchOpenChange(false)}
            >
              {t('library.search.cancel')}
            </button>
          </div>
          <div
            className="home-chat-dock-search-mode"
            role="group"
            aria-label={t('chrome.home.byCategory')}
          >
            <button
              type="button"
              className={`home-chat-dock-search-seg${!categoryBrowse ? ' is-on' : ''}`}
              data-testid="home-chat-dock-by-time"
              aria-pressed={!categoryBrowse}
              onClick={() => {
                if (!categoryBrowse) return
                pulseHostUi('home_browse_mode')
                onCategoryBrowseChange(false)
              }}
            >
              {t('chrome.home.byTime')}
            </button>
            <button
              type="button"
              className={`home-chat-dock-search-seg${categoryBrowse ? ' is-on' : ''}`}
              data-testid="home-chat-dock-by-category"
              aria-pressed={categoryBrowse}
              onClick={() => {
                if (categoryBrowse) return
                pulseHostUi('home_browse_mode')
                onCategoryBrowseChange(true)
              }}
            >
              {t('chrome.home.byCategoryShort')}
            </button>
          </div>
        </div>
      ) : null}
      {searchOpen ? null : (
      <div
        className="home-chat-dock-row"
        role="group"
        aria-label={t('chrome.home.chatDockAria')}
      >
        <div className="home-chat-dock-leading" onKeyDown={handleMenuKey}>
          {hasOptions ? (
            <button
              ref={optionsBtnRef}
              type="button"
              className={`home-chat-dock-options${menuOpen ? ' is-open' : ''}`}
              data-testid="home-chat-dock-options"
              aria-expanded={menuOpen}
              aria-controls={menuOpen ? menuId : undefined}
              aria-haspopup="menu"
              aria-label={t('chrome.home.chatOptions')}
              onClick={() => {
                pulseHostUi('home_chat_options')
                openAtEnd.current = false
                setMenuOpen((v) => !v)
              }}
            >
              <MoreDotsIcon />
            </button>
          ) : null}
          {menuOpen ? (
            <div
              ref={menuRef}
              id={menuId}
              className="home-chat-dock-menu"
              role="menu"
              tabIndex={-1}
              aria-label={t('chrome.home.chatOptions')}
              data-testid="home-chat-dock-menu"
            >
              {canManage ? (
                <button
                  type="button"
                  role="menuitem"
                  tabIndex={-1}
                  className="home-chat-dock-menu-item"
                  data-testid="home-chat-dock-manage"
                  data-guide-target="library-tab"
                  onClick={() => runOption(onEnterHomeManage)}
                >
                  <BrowseCategoryIcon />
                  {t('chrome.dock.manageApps')}
                </button>
              ) : null}
              {onCreateApp ? (
                <button
                  type="button"
                  role="menuitem"
                  tabIndex={-1}
                  className="home-chat-dock-menu-item"
                  data-testid="home-chat-dock-create"
                  data-guide-target="home-chat-dock-create"
                  onClick={() => runOption(onCreateApp)}
                >
                  <PlusIcon />
                  {t('library.toolbar.createApp')}
                </button>
              ) : null}
              {appActions && otherActions ? (
                <div role="separator" className="home-chat-dock-menu-divider" />
              ) : null}
              {onDiscover ? (
                <button
                  type="button"
                  role="menuitem"
                  tabIndex={-1}
                  className="home-chat-dock-menu-item"
                  data-testid="home-chat-dock-discover"
                  data-guide-target="discover-tab"
                  onClick={() => runOption(() => onDiscover())}
                >
                  <svg viewBox="0 0 24 24" aria-hidden>
                    <circle cx="12" cy="12" r="8.5" />
                    <path d="m15.6 8.4-2.1 5.1-5.1 2.1 2.1-5.1z" />
                  </svg>
                  {t('chrome.tab.discover')}
                </button>
              ) : null}
              {onScan ? (
                <button
                  type="button"
                  role="menuitem"
                  tabIndex={-1}
                  className="home-chat-dock-menu-item"
                  data-testid="home-chat-dock-scan"
                  disabled={scanBusy}
                  onClick={() => {
                    runOption(() => {
                      setScanBusy(true)
                      setScanError('')
                      void onScan()
                        .catch((err) => {
                          setScanError(
                            recordAndKeepMessage(err, t('chrome.home.scanUnknown'), {
                              kind: 'host',
                              tags: ['home', 'scan'],
                            }),
                          )
                        })
                        .finally(() => setScanBusy(false))
                    })
                  }}
                >
                  <ScanQrIcon />
                  {t('chrome.home.scan')}
                </button>
              ) : null}
              {infoChrome && (appActions || otherActions) ? (
                <div role="separator" className="home-chat-dock-menu-divider" />
              ) : null}
              {infoChrome ? (
                <button
                  type="button"
                  role="menuitem"
                  tabIndex={-1}
                  className="home-chat-dock-menu-item"
                  data-testid="home-chat-dock-settings"
                  data-guide-target="settings-tab"
                  onClick={() => runOption(() => infoChrome.onOpenSettings())}
                >
                  <svg viewBox="0 0 24 24" aria-hidden>
                    <path d="M4 7h4m5 0h7M4 17h7m5 0h4" />
                    <circle cx="10.5" cy="7" r="2.5" />
                    <circle cx="13.5" cy="17" r="2.5" />
                  </svg>
                  {t('chrome.tab.settings')}
                  {infoChrome.settingsBadge ? (
                    <span className="home-chat-dock-menu-badge" aria-hidden />
                  ) : null}
                </button>
              ) : null}
            </div>
          ) : null}
        </div>

        {onOrganizeApps ? (
          <button
            type="button"
            className="home-chat-dock-center home-chat-dock-organize"
            data-testid="home-chat-dock-organize"
            onClick={() => {
              pulseHostUi('home_organize_apps')
              onOrganizeApps()
            }}
          >
            {t('library.toolbar.assistant')}
          </button>
        ) : (
          <div
            ref={slotRef}
            className="home-chat-dock-center home-chat-dock-composer-slot"
            data-testid="home-chat-dock-composer-slot"
            aria-hidden="true"
          />
        )}

        <div className="home-chat-dock-trailing">
          {onOrganizeApps || !(onOpenChat && cameraOn) ? null : (
            <>
              <input
                ref={cameraInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                hidden
                tabIndex={-1}
                aria-hidden
              />
              <button
                type="button"
                className="home-chat-dock-options home-chat-dock-camera"
                data-testid="home-chat-dock-camera"
                aria-label={t('library.assistant.camera')}
                disabled={cameraBusy}
                onClick={takePhoto}
              >
                <ComposerCameraIcon />
              </button>
            </>
          )}
        </div>
      </div>
      )}
      {scanError ? (
        <HostToast
          message={scanError}
          tone="error"
          onDismiss={() => setScanError('')}
        />
      ) : null}
    </div>
  )
}
