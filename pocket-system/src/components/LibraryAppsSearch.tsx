import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { AppIconBadge } from './AppIconBadge'
import { SearchIcon } from './icons'
import { pulseHostUi } from '../lib/hostUiLane.ts'
import { useT } from '../lib/i18n/react'
import { normalizeCategoryName } from '../lib/libraryOrg.ts'
import {
  pushLibrarySearchRecent,
  readLibrarySearchRecent,
} from '../lib/library/searchRecent.ts'
import { normalizeLibrarySearchQuery } from '../lib/library/search.ts'
import { pushOverlayBack } from '../lib/overlayBack.ts'
import { useAppIconPressGesture } from '../lib/useAppIconPressGesture.ts'
import type { PocketApp } from '../types'

export function useLibraryAppsSearch(pulseId = 'library_search') {
  const [searchOpen, setSearchOpen] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const searchInputRef = useRef<HTMLInputElement>(null)

  const closeSearch = useCallback(() => {
    setSearchOpen(false)
    setSearchQuery('')
  }, [])

  const toggleSearch = useCallback(() => {
    pulseHostUi(pulseId)
    if (searchOpen) {
      closeSearch()
      return
    }
    setSearchOpen(true)
  }, [closeSearch, pulseId, searchOpen])

  useEffect(() => {
    if (!searchOpen) return
    searchInputRef.current?.focus()
  }, [searchOpen])

  useEffect(() => {
    if (!searchOpen) return
    const onDoc = (e: PointerEvent) => {
      const target = e.target
      if (!(target instanceof Node)) return
      const el = target instanceof Element ? target : target.parentElement
      if (!el) return
      if (
        el.closest(
          '.library-search-panel, .library-search-toggle, .library-apps-search-experience',
        )
      ) {
        return
      }
      closeSearch()
    }
    document.addEventListener('pointerdown', onDoc)
    return () => document.removeEventListener('pointerdown', onDoc)
  }, [searchOpen, closeSearch])

  const hasSearchQuery = Boolean(normalizeLibrarySearchQuery(searchQuery))

  return {
    searchOpen,
    searchQuery,
    setSearchQuery,
    searchInputRef,
    closeSearch,
    toggleSearch,
    hasSearchQuery,
  }
}

export function LibraryAppsSearchToggle({
  open,
  onToggle,
  controlsId = 'library-apps-search',
}: {
  open: boolean
  onToggle: () => void
  controlsId?: string
}) {
  const t = useT()
  return (
    <button
      type="button"
      className={`library-search-toggle${open ? ' is-open' : ''}`}
      aria-label={open ? t('library.search.close') : t('library.search.open')}
      aria-expanded={open}
      aria-controls={controlsId}
      aria-pressed={open}
      onClick={onToggle}
    >
      <svg
        className="library-search-icon"
        viewBox="0 0 24 24"
        width="20"
        height="20"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden
      >
        <circle cx="11" cy="11" r="6.2" />
        <path d="M16 16.5 20 20.5" />
      </svg>
    </button>
  )
}

function LibraryAppsSearchBar({
  query,
  onQueryChange,
  onClose,
  inputRef,
  panelId,
}: {
  query: string
  onQueryChange: (value: string) => void
  onClose: () => void
  inputRef: RefObject<HTMLInputElement | null>
  panelId: string
}) {
  const t = useT()
  const hasSearchQuery = Boolean(normalizeLibrarySearchQuery(query))
  return (
    <div className="library-apps-search-bar" role="search" id={panelId}>
      <div className="library-apps-search-field">
        <span className="library-apps-search-field-icon" aria-hidden>
          <SearchIcon size={18} />
        </span>
        <input
          ref={inputRef}
          className="library-apps-search-input"
          value={query}
          onChange={(e) => onQueryChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') onClose()
          }}
          placeholder={t('library.search.apps')}
          aria-label={t('library.search.appsAria')}
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          inputMode="search"
        />
        {hasSearchQuery ? (
          <button
            type="button"
            className="library-apps-search-clear"
            aria-label={t('library.search.clear')}
            onClick={() => onQueryChange('')}
          >
            <svg
              viewBox="0 0 24 24"
              width="18"
              height="18"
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
        className="library-apps-search-cancel"
        onClick={onClose}
      >
        {t('library.search.cancel')}
      </button>
    </div>
  )
}

function LibraryAppsSearchResultRow({
  app,
  onOpen,
  onLongPress,
}: {
  app: PocketApp
  onOpen: () => void
  onLongPress?: () => void
}) {
  const press = useAppIconPressGesture({
    enabled: Boolean(onLongPress),
    onTap: onOpen,
    onLongPress: () => onLongPress?.(),
  })
  const cat = normalizeCategoryName(app.category)
  const secondary = app.description?.trim() || cat || ''
  return (
    <button
      type="button"
      className={`library-apps-search-row${press.pressVisualClass ? ` ${press.pressVisualClass}` : ''}`}
      onClick={press.onClick}
      onContextMenu={press.onContextMenu}
      onPointerDown={press.onPointerDown}
      onPointerMove={press.onPointerMove}
      onPointerUp={press.onPointerUp}
      onPointerLeave={press.onPointerLeave}
      onPointerCancel={press.onPointerCancel}
    >
      <span className="library-apps-search-row-icon" aria-hidden>
        <AppIconBadge icon={app.icon} name={app.name} size={44} lazy />
      </span>
      <span className="library-apps-search-row-copy">
        <span className="library-apps-search-row-title">{app.name}</span>
        {secondary ? (
          <span className="library-apps-search-row-sub">{secondary}</span>
        ) : null}
      </span>
    </button>
  )
}

export function LibraryAppsSearchPanel({
  open,
  active = true,
  query,
  onQueryChange,
  onClose,
  inputRef,
  panelId = 'library-apps-search',
}: {
  open: boolean
  active?: boolean
  query: string
  onQueryChange: (value: string) => void
  onClose: () => void
  inputRef: RefObject<HTMLInputElement | null>
  panelId?: string
}) {
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose
  useEffect(() => {
    if (!open || !active) return
    return pushOverlayBack(
      () => {
        onCloseRef.current()
        return true
      },
      panelId,
      { occludeNativePreview: false },
    )
  }, [open, active, panelId])

  if (!open) return null
  return (
    <div className="library-search-panel">
      <LibraryAppsSearchBar
        query={query}
        onQueryChange={onQueryChange}
        onClose={onClose}
        inputRef={inputRef}
        panelId={panelId}
      />
    </div>
  )
}

export function LibraryAppsSearchExperience({
  open,
  query,
  onQueryChange,
  onClose,
  inputRef,
  apps,
  onOpenApp,
  onLongPressApp,
  panelId = 'library-apps-search',
}: {
  open: boolean
  query: string
  onQueryChange: (value: string) => void
  onClose: () => void
  inputRef: RefObject<HTMLInputElement | null>
  apps: PocketApp[]
  onOpenApp: (id: string) => void
  onLongPressApp?: (id: string) => void
  panelId?: string
}) {
  const t = useT()
  const [recent, setRecent] = useState(() => readLibrarySearchRecent())
  const hasSearchQuery = Boolean(normalizeLibrarySearchQuery(query))
  const orderedApps = useMemo(
    () => [...apps].sort((a, b) => a.name.localeCompare(b.name)),
    [apps],
  )

  useEffect(() => {
    if (open) setRecent(readLibrarySearchRecent())
  }, [open])

  const openAndRemember = useCallback(
    (id: string) => {
      if (hasSearchQuery) pushLibrarySearchRecent(query)
      setRecent(readLibrarySearchRecent())
      onOpenApp(id)
    },
    [hasSearchQuery, onOpenApp, query],
  )

  if (!open) return null

  return (
    <div
      className="library-apps-search-experience"
      data-testid="library-apps-search-experience"
    >
      <LibraryAppsSearchBar
        query={query}
        onQueryChange={onQueryChange}
        onClose={onClose}
        inputRef={inputRef}
        panelId={panelId}
      />
      <div className="library-apps-search-body">
        {hasSearchQuery ? (
          orderedApps.length === 0 ? (
            <p className="library-apps-search-empty">
              {t('library.search.empty')}
            </p>
          ) : (
            <div className="library-apps-search-results" role="list">
              {orderedApps.map((app) => (
                <LibraryAppsSearchResultRow
                  key={app.id}
                  app={app}
                  onOpen={() => openAndRemember(app.id)}
                  onLongPress={
                    onLongPressApp
                      ? () => onLongPressApp(app.id)
                      : undefined
                  }
                />
              ))}
            </div>
          )
        ) : recent.length > 0 ? (
          <div className="library-apps-search-recent">
            <p className="library-apps-search-recent-label">
              {t('library.search.recent')}
            </p>
            <div className="library-apps-search-recent-list" role="list">
              {recent.map((term) => (
                <button
                  key={term}
                  type="button"
                  className="library-apps-search-recent-chip"
                  onClick={() => onQueryChange(term)}
                >
                  {term}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <p className="library-apps-search-hint">{t('library.search.hint')}</p>
        )}
      </div>
    </div>
  )
}
