import {
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from 'react'
import { observeOverlayLayout, overlayViewport } from '../lib/ui/observeHostLayout.ts'
import { useT } from '../lib/i18n/react'
import { pushOverlayBack } from '../lib/overlayBack.ts'
import {
  buildStudioPlusTabs,
  plusTabNudgeScrollLeft,
  plusTabNudgeScrollRight,
  plusTabOverflowEdges,
  resolveStudioPlusTab,
  type StudioPlusTabId,
} from '../lib/studio/plusTabs.ts'

export type StudioPlusProviderId = 'official' | 'byok' | 'ondevice'

export type StudioPlusModelOption = {
  id: string
  label: string
  selected: boolean
  disabled?: boolean
  onSelect: () => void
}

export type StudioPlusProvider = {
  id: StudioPlusProviderId
  label: string
  hint?: string
  models: StudioPlusModelOption[]
}

export type StudioPlusSecondaryItem = {
  id: string
  label: string
  disabled?: boolean
  onClick: () => void
}

export type StudioPlusHarnessSwitch = {
  id: string
  label: string
  checked: boolean
  onChange: (on: boolean) => void
}

export type StudioPlusFlowOption = {
  id: string
  label: string
  selected: boolean
  onSelect: () => void
}

export type StudioComposerPlusPanelProps = {
  open: boolean
  onClose: () => void
  mediaDisabled: boolean
  onPickAlbum: () => void
  onPickCamera: () => void
  /** Output-tab rows; omit all to hide the Output tab. */
  showThinking?: boolean
  thinkingEnabled?: boolean
  onThinkingChange?: (on: boolean) => void
  liveOutputEnabled?: boolean
  onLiveOutputChange?: (on: boolean) => void
  showHeavy?: boolean
  heavyEnabled?: boolean
  onHeavyChange?: (on: boolean) => void
  flowOptions?: StudioPlusFlowOption[]
  harnessSwitches?: StudioPlusHarnessSwitch[]
  providers?: StudioPlusProvider[]
  secondaryItems: StudioPlusSecondaryItem[]
}

function PlusSwitchRow({
  label,
  checked,
  onChange,
}: {
  label: string
  checked: boolean
  onChange: (on: boolean) => void
}) {
  return (
    <label className="studio-plus-switch">
      <span className="studio-plus-switch-label">{label}</span>
      <span className="settings-switch">
        <input
          type="checkbox"
          role="switch"
          className="settings-switch-input"
          checked={checked}
          onChange={(e) => onChange(e.target.checked)}
        />
        <span className="settings-switch-track" aria-hidden="true" />
      </span>
    </label>
  )
}

function PlusTabNudgeIcon({ dir }: { dir: 'prev' | 'next' }) {
  return (
    <svg viewBox="0 0 16 16" width={14} height={14} aria-hidden>
      <path
        d={dir === 'prev' ? 'M10 3 5 8l5 5' : 'M6 3l5 5-5 5'}
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

export function StudioComposerPlusPanel({
  open,
  onClose,
  mediaDisabled,
  onPickAlbum,
  onPickCamera,
  showThinking = false,
  thinkingEnabled = false,
  onThinkingChange,
  liveOutputEnabled = false,
  onLiveOutputChange,
  showHeavy = false,
  heavyEnabled = false,
  onHeavyChange,
  flowOptions = [],
  harnessSwitches = [],
  providers = [],
  secondaryItems,
}: StudioComposerPlusPanelProps) {
  const tr = useT()
  const titleId = useId()
  const selectedProvider = providers.find((p) =>
    p.models.some((m) => m.selected),
  )
  const [providerId, setProviderId] = useState<StudioPlusProviderId | null>(
    selectedProvider?.id ?? providers[0]?.id ?? null,
  )
  const showLiveOutput = Boolean(onLiveOutputChange)
  const showOutputTab =
    (showThinking && Boolean(onThinkingChange)) ||
    showLiveOutput ||
    (showHeavy && Boolean(onHeavyChange))
  const tabs = useMemo(
    () =>
      buildStudioPlusTabs({
        model: providers.length > 0,
        flow: flowOptions.length + harnessSwitches.length > 0,
        output: showOutputTab,
        more: secondaryItems.length > 0,
      }),
    [
      flowOptions.length,
      harnessSwitches.length,
      providers.length,
      secondaryItems.length,
      showOutputTab,
    ],
  )
  const [tabId, setTabId] = useState<StudioPlusTabId>(() =>
    resolveStudioPlusTab(tabs, 'media'),
  )
  const panelRef = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const panel = panelRef.current
    const layer = panel?.parentElement
    if (!panel || !layer) return
    const fit = () => {
      const viewport = overlayViewport()
      const anchor = layer.getBoundingClientRect().top
      // If the composer consumes the remaining space, cover it until dismissal.
      const bottom = Math.min(viewport.top + viewport.height - 8,
        Math.max(anchor - 8, viewport.top + 160))
      panel.style.bottom = `calc(100% + ${anchor - bottom}px)`
      panel.style.setProperty('--plus-room', `${Math.max(0, bottom - viewport.top - 8)}px`)
    }
    fit()
    const resize = new ResizeObserver(fit)
    resize.observe(layer)
    const stop = observeOverlayLayout(fit)
    return () => {
      resize.disconnect()
      stop()
    }
  }, [])
  const tablistRef = useRef<HTMLDivElement | null>(null)
  const [overflow, setOverflow] = useState({ start: false, end: false })

  const measureOverflow = () => {
    const el = tablistRef.current
    if (!el) return
    const next = plusTabOverflowEdges({
      scrollLeft: el.scrollLeft,
      clientWidth: el.clientWidth,
      scrollWidth: el.scrollWidth,
    })
    setOverflow((prev) =>
      prev.start === next.start && prev.end === next.end ? prev : next,
    )
  }

  useEffect(() => {
    if (!open) return
    setProviderId(selectedProvider?.id ?? providers[0]?.id ?? null)
  }, [open, providers, selectedProvider?.id])

  useEffect(() => {
    if (!open) return
    setTabId((prev) => resolveStudioPlusTab(tabs, prev))
  }, [open, tabs])

  useLayoutEffect(() => {
    if (!open) return
    const list = tablistRef.current
    const active = list?.querySelector<HTMLElement>(
      `[data-plus-tab="${resolveStudioPlusTab(tabs, tabId)}"]`,
    )
    if (list && active) {
      const left = active.offsetLeft
      const right = left + active.offsetWidth
      if (left < list.scrollLeft) list.scrollLeft = left
      else if (right > list.scrollLeft + list.clientWidth) {
        list.scrollLeft = right - list.clientWidth
      }
    }
    measureOverflow()
  }, [open, tabId, tabs])

  useEffect(() => {
    if (!open) return
    const list = tablistRef.current
    if (!list) return
    const onScroll = () => measureOverflow()
    list.addEventListener('scroll', onScroll, { passive: true })
    const ro = new ResizeObserver(onScroll)
    ro.observe(list)
    return () => {
      list.removeEventListener('scroll', onScroll)
      ro.disconnect()
    }
  }, [open, tabs])

  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseRef.current()
    }
    window.addEventListener('keydown', onKey)
    const unback = pushOverlayBack(
      () => {
        onCloseRef.current()
        return true
      },
      'studio-composer-plus',
      { occludeNativePreview: false },
    )
    return () => {
      window.removeEventListener('keydown', onKey)
      unback()
    }
  }, [open])

  if (!open) return null

  const activeTab = resolveStudioPlusTab(tabs, tabId)
  const active =
    providers.find((p) => p.id === providerId) || providers[0] || null
  const showTabs = tabs.length > 1
  const tabLabel = (id: StudioPlusTabId) => {
    if (id === 'media') return tr('studio.composer.attach')
    if (id === 'model') return tr('studio.composer.model')
    if (id === 'flow') return tr('studio.composer.flow')
    if (id === 'output') return tr('studio.composer.plusTab.output')
    return tr('studio.composer.plusTab.more')
  }

  const nudge = (dir: 'prev' | 'next') => {
    const list = tablistRef.current
    if (!list) return
    const items = Array.from(list.querySelectorAll<HTMLElement>('[data-plus-tab]')).map(
      (el) => ({ offsetLeft: el.offsetLeft, offsetWidth: el.offsetWidth }),
    )
    const next =
      dir === 'prev'
        ? plusTabNudgeScrollLeft(items, list.scrollLeft)
        : plusTabNudgeScrollRight(items, list.scrollLeft, list.clientWidth)
    if (next == null) return
    list.scrollTo({ left: next, behavior: 'smooth' })
  }

  const onTabKeyDown = (e: ReactKeyboardEvent, index: number) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return
    e.preventDefault()
    const delta = e.key === 'ArrowRight' ? 1 : -1
    const next = tabs[(index + delta + tabs.length) % tabs.length]
    setTabId(next)
    const el = tablistRef.current?.querySelector<HTMLElement>(
      `[data-plus-tab="${next}"]`,
    )
    el?.focus()
  }

  return (
    <div className="studio-plus-layer">
      <button
        type="button"
        className="studio-plus-backdrop"
        aria-label={tr('studio.composer.plusClose')}
        onClick={onClose}
      />
      <div
        ref={panelRef}
        className="studio-plus-panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
      >
        <p
          id={titleId}
          className={`studio-plus-title${showTabs ? ' is-hidden' : ''}`}
        >
          {tr('studio.composer.plus')}
        </p>
        <div className="studio-plus-body">
          {activeTab === 'media' ? (
            <div className="studio-plus-section" role="tabpanel">
              <div className="studio-plus-tiles">
                <button
                  type="button"
                  className="studio-plus-tile"
                  disabled={mediaDisabled}
                  onClick={() => {
                    onPickAlbum()
                    onClose()
                  }}
                >
                  {tr('studio.composer.album')}
                </button>
                <button
                  type="button"
                  className="studio-plus-tile"
                  disabled={mediaDisabled}
                  onClick={() => {
                    onPickCamera()
                    onClose()
                  }}
                >
                  {tr('studio.composer.camera')}
                </button>
              </div>
            </div>
          ) : null}
          {activeTab === 'output' && showOutputTab ? (
            <div className="studio-plus-section" role="tabpanel">
              {showThinking && onThinkingChange ? (
                <PlusSwitchRow
                  label={tr('studio.composer.thinking')}
                  checked={thinkingEnabled}
                  onChange={onThinkingChange}
                />
              ) : null}
              {showLiveOutput && onLiveOutputChange ? (
                <PlusSwitchRow
                  label={tr('studio.composer.liveOutput')}
                  checked={liveOutputEnabled}
                  onChange={onLiveOutputChange}
                />
              ) : null}
              {showHeavy && onHeavyChange ? (
                <PlusSwitchRow
                  label={tr('studio.heavy.label')}
                  checked={heavyEnabled}
                  onChange={onHeavyChange}
                />
              ) : null}
            </div>
          ) : null}
          {activeTab === 'flow' ? (
            <div className="studio-plus-section" role="tabpanel">
              {flowOptions.length ? (
                <div className="studio-plus-flow">
                  <p className="studio-plus-section-title">
                    {tr('studio.composer.flow')}
                  </p>
                  <div className="studio-plus-flow-options">
                    {flowOptions.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        className={
                          item.selected
                            ? 'studio-plus-flow-option is-selected'
                            : 'studio-plus-flow-option'
                        }
                        aria-pressed={item.selected}
                        onClick={item.onSelect}
                      >
                        {item.label}
                      </button>
                    ))}
                  </div>
                </div>
              ) : null}
              {harnessSwitches.length ? (
                <div className="studio-plus-switches">
                  {harnessSwitches.map((item) => (
                    <PlusSwitchRow
                      key={item.id}
                      label={item.label}
                      checked={item.checked}
                      onChange={item.onChange}
                    />
                  ))}
                </div>
              ) : null}
            </div>
          ) : null}
          {activeTab === 'model' && providers.length ? (
            <div className="studio-plus-section" role="tabpanel">
              <p className="studio-plus-section-title">
                {tr('studio.composer.model')}
              </p>
              {providers.length > 1 ? (
                <div className="studio-plus-providers" role="tablist">
                  {providers.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      role="tab"
                      aria-selected={active?.id === p.id}
                      className={`studio-plus-provider${
                        active?.id === p.id ? ' is-active' : ''
                      }`}
                      onClick={() => setProviderId(p.id)}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              ) : null}
              {active?.hint ? (
                <p className="field-hint">{active.hint}</p>
              ) : null}
              <div className="studio-plus-models" role="listbox">
                {(active?.models || []).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    role="option"
                    aria-selected={m.selected}
                    className={`studio-plus-model${
                      m.selected ? ' is-selected' : ''
                    }`}
                    disabled={m.disabled}
                    onClick={() => {
                      if (!m.disabled) m.onSelect()
                    }}
                  >
                    <span className="studio-plus-model-name">{m.label}</span>
                    <span
                      className={`studio-plus-radio${m.selected ? ' is-on' : ''}`}
                      aria-hidden
                    />
                  </button>
                ))}
              </div>
            </div>
          ) : null}
          {activeTab === 'more' && secondaryItems.length ? (
            <div className="studio-plus-section studio-plus-secondary" role="tabpanel">
              {secondaryItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className="studio-plus-secondary-item"
                  disabled={item.disabled}
                  onClick={() => {
                    item.onClick()
                    onClose()
                  }}
                >
                  {item.label}
                </button>
              ))}
            </div>
          ) : null}
        </div>
        {showTabs ? (
          <div
            className={`studio-plus-tabs${
              overflow.start ? ' is-overflow-start' : ''
            }${overflow.end ? ' is-overflow-end' : ''}`}
          >
            {overflow.start ? (
              <button
                type="button"
                className="studio-plus-tab-nudge is-start"
                aria-label={tr('studio.composer.plusTabs.prev')}
                onClick={() => nudge('prev')}
              >
                <PlusTabNudgeIcon dir="prev" />
              </button>
            ) : null}
            <div
              ref={tablistRef}
              className="studio-plus-tablist"
              role="tablist"
              aria-label={tr('studio.composer.plusTabs')}
            >
              {tabs.map((id, index) => (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  data-plus-tab={id}
                  aria-selected={activeTab === id}
                  className={`studio-plus-tab${
                    activeTab === id ? ' is-active' : ''
                  }`}
                  onClick={() => setTabId(id)}
                  onKeyDown={(e) => onTabKeyDown(e, index)}
                >
                  {tabLabel(id)}
                </button>
              ))}
            </div>
            {overflow.end ? (
              <button
                type="button"
                className="studio-plus-tab-nudge is-end"
                aria-label={tr('studio.composer.plusTabs.next')}
                onClick={() => nudge('next')}
              >
                <PlusTabNudgeIcon dir="next" />
              </button>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  )
}
