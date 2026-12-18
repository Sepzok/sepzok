import { useEffect, useLayoutEffect, useRef, type ReactNode, type Ref } from 'react'
import { HostScanButton } from './HostScanButton'
import { SearchIcon } from './icons'
import { pulseHostUi } from '../lib/hostUiLane.ts'
import { useT } from '../lib/i18n/react'
import type { HomeScope } from '../lib/library/homeScope.ts'
import { normalizeLibrarySearchQuery } from '../lib/library/search.ts'

interface Props {
  scope: HomeScope
  pageCount: number
  pageIndex: number
  onPageIndex: (index: number) => void
  searchQuery: string
  onSearchQueryChange: (value: string) => void
  searchOpen: boolean
  onSearchOpenChange: (open: boolean) => void
  /** Search layer: show category grouping (includes favorites). */
  categoryBrowse: boolean
  onCategoryBrowseChange: (on: boolean) => void
  /** Linked scope: filter by paired device origin. */
  deviceFilterOptions?: Array<{ origin: string; label: string }>
  deviceFilter?: string
  onDeviceFilterChange?: (origin: string) => void
  onScan?: () => Promise<void>
  dots?: ReactNode
  /** Mobile shows the search shortcut here and the field inside the chat dock. */
  hideToolIcons?: boolean
  mobileSearchRef?: Ref<HTMLButtonElement>
}

export function HomePagerChrome({
  scope,
  pageCount,
  pageIndex,
  onPageIndex,
  searchQuery,
  onSearchQueryChange,
  searchOpen,
  onSearchOpenChange,
  categoryBrowse,
  onCategoryBrowseChange,
  deviceFilterOptions,
  deviceFilter,
  onDeviceFilterChange,
  onScan,
  dots,
  hideToolIcons = false,
  mobileSearchRef,
}: Props) {
  const t = useT()
  const inputRef = useRef<HTMLInputElement>(null)
  const searchLayerRef = useRef<HTMLDivElement>(null)
  const searchToggleRef = useRef<HTMLButtonElement>(null)
  const hasQuery = Boolean(normalizeLibrarySearchQuery(searchQuery))

  const setQuery = (value: string) => {
    pulseHostUi('home_search')
    onSearchQueryChange(value)
  }

  const showShortcut = hideToolIcons && !searchOpen
  const showFloatingSearch = searchOpen && !hideToolIcons
  const dotsRef = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    const strip = dotsRef.current
    if (!hideToolIcons || !strip || pageCount <= 1) return
    // Only scroll this strip, never the launcher or its outer phone frame.
    const revealPage = () => {
      const active = strip.querySelector<HTMLElement>('[aria-selected="true"]')
      if (!active || strip.scrollWidth <= strip.clientWidth) return
      const left = active.offsetLeft
      const right = left + active.offsetWidth
      if (left < strip.scrollLeft) strip.scrollLeft = left
      else if (right > strip.scrollLeft + strip.clientWidth) {
        strip.scrollLeft = right - strip.clientWidth
      }
    }
    revealPage()
    const observer = new ResizeObserver(revealPage)
    observer.observe(strip)
    // The app grid has a native wheel handler that would otherwise page it.
    const onWheel = (event: WheelEvent) => {
      if (strip.scrollWidth > strip.clientWidth) event.stopPropagation()
    }
    strip.addEventListener('wheel', onWheel, { passive: true })
    return () => {
      observer.disconnect()
      strip.removeEventListener('wheel', onWheel)
    }
  }, [hideToolIcons, pageCount, pageIndex, searchOpen])

  useEffect(() => {
    if (!showFloatingSearch) return
    const onDoc = (e: PointerEvent) => {
      const target = e.target
      if (!(target instanceof Node)) return
      if (searchLayerRef.current?.contains(target)) return
      if (searchToggleRef.current?.contains(target)) return
      onSearchOpenChange(false)
    }
    document.addEventListener('pointerdown', onDoc)
    return () => document.removeEventListener('pointerdown', onDoc)
  }, [showFloatingSearch, onSearchOpenChange])

  return (
    <div className="home-pager-chrome">
      {showFloatingSearch ? (
        <div className="home-pager-chrome-search-layer" ref={searchLayerRef}>
          <div className="home-pager-chrome-search-bar">
            <span className="home-pager-chrome-search-lead" aria-hidden>
              <SearchIcon size={18} />
            </span>
            <input
              ref={inputRef}
              className="home-pager-chrome-search-input"
              value={searchQuery}
              autoFocus
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Escape') {
                  if (hasQuery) setQuery('')
                  else {
                    onSearchOpenChange(false)
                    inputRef.current?.blur()
                  }
                }
              }}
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
                className="home-pager-chrome-tool-btn"
                aria-label={t('chrome.home.searchClear')}
                onClick={() => setQuery('')}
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
          <div className="home-pager-chrome-search-tools" role="group">
            <button
              type="button"
              className={`home-pager-chrome-tool-btn text${categoryBrowse ? ' is-on' : ''}`}
              aria-pressed={categoryBrowse}
              onClick={() => {
                pulseHostUi('home_browse_mode')
                onCategoryBrowseChange(!categoryBrowse)
              }}
            >
              {t('chrome.home.byCategory')}
            </button>
            {scope === 'linked' && deviceFilterOptions && deviceFilterOptions.length > 0 ? (
              <div
                className="home-pager-chrome-device-filters"
                role="group"
                aria-label={t('chrome.home.byDevice')}
              >
                <button
                  type="button"
                  className={`home-pager-chrome-tool-btn text${!deviceFilter ? ' is-on' : ''}`}
                  aria-pressed={!deviceFilter}
                  onClick={() => onDeviceFilterChange?.('')}
                >
                  {t('chrome.home.allDevices')}
                </button>
                {deviceFilterOptions.map((d) => (
                  <button
                    key={d.origin}
                    type="button"
                    className={`home-pager-chrome-tool-btn text${
                      deviceFilter === d.origin ? ' is-on' : ''
                    }`}
                    aria-pressed={deviceFilter === d.origin}
                    onClick={() => onDeviceFilterChange?.(d.origin)}
                  >
                    {d.label}
                  </button>
                ))}
              </div>
            ) : null}
          </div>
        </div>
      ) : null}
      <div className={`home-pager-chrome-bar${showShortcut ? ' home-pager-chrome-bar--mobile' : ''}`}>
        {showShortcut ? (
          <button
            ref={mobileSearchRef}
            type="button"
            className="home-pager-search-shortcut"
            data-testid="home-chat-dock-search"
            onClick={() => {
              pulseHostUi('home_search')
              onSearchOpenChange(true)
            }}
          >
            <span className="glass-tip">
              <SearchIcon size={16} />
              {t('chrome.home.searchAria')}
            </span>
          </button>
        ) : null}
        <div
          ref={dotsRef}
          className="home-pager-chrome-dots"
          role="tablist"
          onPointerDown={(event) => {
            const strip = event.currentTarget
            if (hideToolIcons && strip.scrollWidth > strip.clientWidth) event.stopPropagation()
          }}
          hidden={showShortcut && !dots && pageCount <= 1}
        >
          {dots ??
            (pageCount > 1
              ? Array.from({ length: pageCount }, (_, index) => (
                  <button
                    key={index}
                    type="button"
                    role="tab"
                    aria-selected={index === pageIndex}
                    aria-label={t('library.apps.screenDot', { n: index + 1 })}
                    className={`apps-screen-dot${index === pageIndex ? ' is-on' : ''}`}
                    onClick={() => onPageIndex(index)}
                  />
                ))
              : (
                  <span className="home-pager-chrome-dot-spacer" aria-hidden />
                ))}
        </div>
        {hideToolIcons ? null : (
          <div
            className="home-pager-chrome-cluster home-pager-chrome-cluster--tools-only"
            role="toolbar"
            aria-label={t('chrome.home.browseToolsAria')}
          >
            <div className="home-pager-chrome-actions">
              <button
                ref={searchToggleRef}
                type="button"
                className={`home-pager-chrome-tool-btn${
                  searchOpen || hasQuery ? ' is-on' : ''
                }`}
                aria-label={t('chrome.home.searchAria')}
                aria-pressed={searchOpen}
                onClick={() => {
                  pulseHostUi('home_search')
                  onSearchOpenChange(!searchOpen)
                }}
              >
                <SearchIcon size={18} />
              </button>
              {onScan ? (
                <HostScanButton
                  className="home-pager-chrome-tool-btn home-pager-chrome-scan"
                  onScan={onScan}
                />
              ) : null}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
