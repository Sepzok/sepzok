import { useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import type { DirectionNode } from '../lib/createGuide/directionTaxonomy/types.ts'
import type { KeptIdea } from '../lib/createGuide/ideaKeep.ts'
import { keptIdeaCardText } from '../lib/createGuide/ideaKeep.ts'
import { getDirectionNode } from '../lib/createGuide/directionTaxonomy/index.ts'
import {
  directionLabel,
  l4Leaves,
  leafParentLabel,
  listIdeaL0Sections,
} from '../lib/createGuide/ideaDirectionBoard.ts'
import {
  directionPathLabel,
  emptyIdeaDirectionScope,
  ideaDirectionScopeHas,
  ideaDirectionScopePaths,
  ideaMixPathLines,
  toggleIdeaDirectionScopeId,
  type IdeaDirectionScope,
} from '../lib/createGuide/ideaDirectionScope.ts'
import { useHostKeyboardOpen } from '../lib/studio/useHostKeyboardOpen.ts'
import { IdeaDirectionDirs } from './idea/IdeaDirectionDirs.tsx'
import {
  IdeaBulbIcon,
  IdeaChevronIcon,
  IdeaDotsIcon,
  IdeaRefreshIcon,
  IdeaShuffleIcon,
  IdeaSparkIcon,
  IdeaStarIcon,
} from './idea/ideaBenchIcons.tsx'
import { focusMenuItem } from './focusMenuItem.ts'
import { Modal } from './Modal.tsx'

export type IdeaBenchOverlay = 'none' | 'kit' | 'keeps'

type Props = {
  locale: 'zh-CN' | 'en'
  overlay: IdeaBenchOverlay
  kitBody: ReactNode
  kitTags: readonly string[]
  keeps: readonly KeptIdea[]
  cardTitle: string
  cardBody: string
  /** Model-picked mix words for the current spot card. */
  cardMix?: string
  notice?: string
  loading: boolean
  busy: boolean
  labels: {
    refresh: string
    changeDirection: string
    expand: string
    collapse: string
    expandCard: string
    notes: string
    notesClose: string
    idle: string
    more: string
    execute: string
    discard: string
    keep: string
    fork: string
    kit: string
    keepList: string
    emptyKeep: string
    loading: string
    scopePicks: string
    clearScope: string
    leavesDone: string
    levelBack: string
    descendantPicked: string
  }
  notesOpen: boolean
  /** False while the idea floor is kept mounted but hidden (other create tabs). */
  active?: boolean
  onToggleNotes: () => void
  onScopeChange: (scopeIds: string[]) => void
  onChangeDirection: () => void
  onDiscard: () => void
  onKeep: () => void
  onExecute: () => void
  onFork: () => void
  onOpenKit: () => void
  onOpenKeeps: () => void
  onKeepExecute: (id: string) => void
  onKeepDiscard: (id: string) => void
}

export function CreateIdeaWorkbench({
  locale,
  overlay,
  kitBody,
  kitTags,
  keeps,
  cardTitle,
  cardBody,
  cardMix = '',
  notice = '',
  loading,
  busy,
  labels,
  active = true,
  onScopeChange,
  onChangeDirection,
  onDiscard,
  onKeep,
  onExecute,
  onFork,
  onOpenKit,
  onOpenKeeps,
  onKeepExecute,
  onKeepDiscard,
}: Props) {
  const sections = useMemo(() => listIdeaL0Sections(), [])
  /** Browse leaf strip: only after the user opens an L3 tile grid (not catalog-first). */
  const [activeL3, setActiveL3] = useState<string | null>(null)
  const [scope, setScope] = useState<IdeaDirectionScope>(() =>
    emptyIdeaDirectionScope(),
  )
  const [moreOpen, setMoreOpen] = useState(false)
  const [leavesOpen, setLeavesOpen] = useState(false)
  const [cardCollapsed, setCardCollapsed] = useState(false)
  const moreBtnRef = useRef<HTMLButtonElement | null>(null)
  const moreMenuRef = useRef<HTMLDivElement | null>(null)
  /**
   * Soft keyboard up: the card folds to its one-line bar instead of being
   * squeezed. It returns to the user's own state when the keyboard closes.
   */
  const keyboardOpen = useHostKeyboardOpen()

  const browseLeaves = useMemo(() => l4Leaves(activeL3), [activeL3])
  const pathLines = useMemo(() => {
    const mix = cardMix.trim()
    if (mix) {
      return ideaMixPathLines({
        mix,
        locale,
        preferAncestorIds: scope.ids,
      })
    }
    return ideaDirectionScopePaths(scope.ids, locale)
  }, [cardMix, locale, scope.ids])

  useEffect(() => {
    onScopeChange(scope.ids)
  }, [scope.ids, onScopeChange])

  useEffect(() => {
    if (active) return
    setLeavesOpen(false)
    setMoreOpen(false)
  }, [active])

  useEffect(() => {
    if (!moreOpen) return
    if (moreMenuRef.current) focusMenuItem(moreMenuRef.current, 'Home')
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target
      if (!(target instanceof Node)) return
      if (moreMenuRef.current?.contains(target)) return
      if (moreBtnRef.current?.contains(target)) return
      setMoreOpen(false)
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      setMoreOpen(false)
      moreBtnRef.current?.focus()
    }
    document.addEventListener('pointerdown', onPointerDown, true)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [moreOpen])

  const toggleScope = (id: string) => {
    setScope((cur) => toggleIdeaDirectionScopeId(cur, id))
  }

  const handleChangeDirection = () => {
    setScope(emptyIdeaDirectionScope())
    onChangeDirection()
  }

  const empty = !loading && !cardTitle.trim()
  const compact = (!loading && !empty && cardCollapsed) || keyboardOpen
  useEffect(() => {
    if (compact) setMoreOpen(false)
  }, [compact])
  const expandCard = () => {
    // The keyboard folds the card; tapping it hands the screen back first.
    if (keyboardOpen && document.activeElement instanceof HTMLElement) {
      document.activeElement.blur()
    }
    setCardCollapsed(false)
  }
  const canOpenLeaves =
    overlay === 'none' && (browseLeaves.length > 0 || scope.ids.length > 0)

  const renderLeafChip = (
    leaf: DirectionNode,
    opts: {
      selected: boolean
      listItem?: boolean
      onClick: () => void
    },
  ) => {
    const l3 = leafParentLabel(leaf, locale)
    const className = opts.selected
      ? 'studio-idea-leaf-pick is-on is-scoped'
      : 'studio-idea-leaf-pick'
    return (
      <button
        key={leaf.id}
        type="button"
        className={className}
        role={opts.listItem ? 'listitem' : undefined}
        data-testid="create-idea-leaf"
        data-scope-id={leaf.id}
        data-scope-depth="4"
        aria-pressed={opts.selected}
        disabled={busy}
        onClick={opts.onClick}
      >
        {l3 ? (
          <span className="studio-idea-leaf-l3" data-testid="create-idea-leaf-l3">
            {l3}
          </span>
        ) : null}
        <span className="studio-idea-leaf-word">{directionLabel(leaf, locale)}</span>
      </button>
    )
  }

  const leavesModal =
    active && leavesOpen && overlay === 'none' ? (
      <Modal
        title={labels.scopePicks}
        confirmLabel={labels.leavesDone}
        showCancel={false}
        onConfirm={() => setLeavesOpen(false)}
        onCancel={() => setLeavesOpen(false)}
        className="studio-idea-leaves-modal"
      >
        {scope.ids.length > 0 ? (
          <div
            className="studio-idea-scope-paths"
            data-testid="create-idea-scope-paths"
          >
            {scope.ids.map((id) => {
              const node = getDirectionNode(id)
              if (!node) return null
              return (
                <button
                  key={id}
                  type="button"
                  className="studio-idea-scope-path-chip"
                  data-testid="create-idea-scope-chip"
                  disabled={busy}
                  onClick={() => toggleScope(id)}
                >
                  {directionPathLabel(node, locale)}
                </button>
              )
            })}
          </div>
        ) : null}
        {browseLeaves.length > 0 ? (
          <div
            className="studio-idea-leaves-all"
            data-testid="create-idea-leaves"
            role="list"
          >
            {browseLeaves.map((leaf) =>
              renderLeafChip(leaf, {
                selected: ideaDirectionScopeHas(scope, leaf.id),
                listItem: true,
                onClick: () => toggleScope(leaf.id),
              }),
            )}
          </div>
        ) : null}
      </Modal>
    ) : null

  return (
    <div className="studio-idea-bench" data-testid="create-idea-bench">
      <div className="studio-idea-bench-top">
        {overlay === 'kit' ? (
          <div className="studio-idea-bench-overlay" data-testid="create-idea-kit">
            {kitBody}
          </div>
        ) : overlay === 'keeps' ? (
          <div
            className="studio-idea-bench-overlay"
            data-testid="create-idea-keeps"
            role="list"
          >
            {keeps.length === 0 ? (
              <p className="studio-idea-bench-empty">{labels.emptyKeep}</p>
            ) : (
              keeps.map((row) => (
                <div key={row.id} className="studio-idea-keep-row" role="listitem">
                  <div className="studio-idea-keep-copy">
                    <span className="studio-idea-keep-title">{row.title}</span>
                    {row.body ? (
                      <span className="studio-idea-keep-body">{row.body}</span>
                    ) : null}
                  </div>
                  <div className="studio-idea-keep-actions">
                    <button
                      type="button"
                      className="glass-primary"
                      disabled={busy}
                      onClick={() => onKeepExecute(row.id)}
                    >
                      {labels.execute}
                    </button>
                    <button
                      type="button"
                      className="glass-ghost"
                      disabled={busy}
                      onClick={() => onKeepDiscard(row.id)}
                    >
                      {labels.discard}
                    </button>
                  </div>
                  <span className="studio-sr-only">{keptIdeaCardText(row)}</span>
                </div>
              ))
            )}
          </div>
        ) : (
          <IdeaDirectionDirs
            locale={locale}
            sections={sections}
            scope={scope}
            busy={busy}
            labels={{
              levelBack: labels.levelBack,
              descendantPicked: labels.descendantPicked,
              clearScope: labels.clearScope,
            }}
            onActiveL3={(l3Id) => {
              setActiveL3(l3Id)
            }}
            onToggleScope={toggleScope}
            onClearScope={() => setScope(emptyIdeaDirectionScope())}
          />
        )}
      </div>
      {kitTags.length > 0 && overlay !== 'kit' ? (
        <div className="studio-idea-kit-tags">
          {kitTags.map((tag) => (
            <button
              key={tag}
              type="button"
              className="studio-idea-kit-tag"
              onClick={onOpenKit}
            >
              {tag}
            </button>
          ))}
        </div>
      ) : null}
      <div
        className={[
          'studio-idea-spot',
          'glass-card',
          'is-float',
          loading ? 'is-loading' : '',
          empty ? 'is-idle' : '',
          compact ? 'is-collapsed' : '',
        ]
          .filter(Boolean)
          .join(' ')}
        data-testid="create-idea-spot"
      >
        {compact ? (
          <div className="studio-idea-spot-bar">
            {empty ? (
              <button
                type="button"
                className="studio-idea-spot-bar-title is-hint"
                data-testid="create-idea-spot-tap"
                disabled={busy}
                onClick={onDiscard}
              >
                {labels.idle}
              </button>
            ) : (
              <button
                type="button"
                className="studio-idea-spot-bar-title"
                disabled={loading}
                onClick={expandCard}
              >
                {loading ? labels.loading : cardTitle}
              </button>
            )}
            <div className="studio-idea-spot-bar-actions">
              <button
                type="button"
                className="studio-idea-bar-icon"
                data-testid="create-idea-spot-change-direction"
                aria-label={labels.changeDirection}
                title={labels.changeDirection}
                disabled={busy || loading || empty}
                onClick={handleChangeDirection}
              >
                <IdeaShuffleIcon size={20} />
              </button>
              <button
                type="button"
                className="studio-idea-bar-icon"
                data-testid="create-idea-spot-refresh"
                aria-label={labels.refresh}
                title={labels.refresh}
                disabled={busy || loading || empty}
                onClick={onDiscard}
              >
                <IdeaRefreshIcon size={20} />
              </button>
              <button
                type="button"
                className="studio-idea-bar-icon studio-idea-spot-toggle"
                data-testid="create-idea-spot-toggle"
                aria-expanded={false}
                aria-label={labels.expandCard}
                title={labels.expandCard}
                disabled={loading || empty}
                onClick={expandCard}
              >
                <IdeaChevronIcon dir="up" size={20} />
              </button>
            </div>
          </div>
        ) : (
          <>
            <div
              className="studio-idea-spot-content"
              key={loading ? 'loading' : cardTitle}
            >
              {notice ? (
                <p className="studio-idea-spot-notice" role="status">
                  {notice}
                </p>
              ) : null}
              {loading ? (
                <div className="studio-idea-spot-stage" role="status">
                  <span className="studio-idea-spot-stage-icon">
                    <IdeaSparkIcon size={20} />
                  </span>
                  <span className="studio-idea-spot-stage-text">
                    {labels.loading}
                  </span>
                </div>
              ) : empty ? (
                <button
                  type="button"
                  className="studio-idea-spot-tap studio-idea-spot-stage"
                  data-testid="create-idea-spot-tap"
                  disabled={busy}
                  onClick={onDiscard}
                >
                  <span className="studio-idea-spot-stage-icon">
                    <IdeaBulbIcon size={20} />
                  </span>
                  <span className="studio-idea-spot-stage-text">
                    {labels.idle}
                  </span>
                </button>
              ) : (
                <>
                  <div className="studio-idea-spot-head">
                    <p className="studio-idea-spot-title glass-card__title">
                      {cardTitle}
                    </p>
                    <button
                      type="button"
                      className="studio-idea-bar-icon studio-idea-spot-toggle"
                      data-testid="create-idea-spot-toggle"
                      aria-expanded={true}
                      aria-label={labels.collapse}
                      title={labels.collapse}
                      onClick={() => setCardCollapsed(true)}
                    >
                      <IdeaChevronIcon dir="down" size={20} />
                    </button>
                  </div>
                  {cardBody ? (
                    <p className="studio-idea-spot-body glass-card__text">
                      {cardBody}
                    </p>
                  ) : null}
                  {pathLines.length > 0 ? (
                    <button
                      type="button"
                      className="studio-idea-spot-mix glass-card__tags"
                      data-testid="create-idea-spot-mix"
                      disabled={busy}
                      onClick={() => {
                        if (canOpenLeaves) {
                          setLeavesOpen(true)
                        } else {
                          setCardCollapsed(true)
                        }
                      }}
                    >
                      {pathLines.map((line) => (
                        <span
                          key={line}
                          className="studio-idea-spot-path glass-card__tag"
                        >
                          {line}
                        </span>
                      ))}
                    </button>
                  ) : null}
                </>
              )}
            </div>
            <div className="studio-idea-spot-actions glass-card__actions">
              <button
                type="button"
                className="glass-action"
                data-testid="create-idea-spot-change-direction"
                disabled={busy || loading || empty}
                onClick={handleChangeDirection}
              >
                <IdeaShuffleIcon />
                <span className="glass-action__label">
                  {labels.changeDirection}
                </span>
              </button>
              <button
                type="button"
                className="glass-action"
                data-testid="create-idea-spot-refresh"
                disabled={busy || loading || empty}
                onClick={onDiscard}
              >
                <IdeaRefreshIcon />
                <span className="glass-action__label">{labels.refresh}</span>
              </button>
              <button
                type="button"
                className="glass-action"
                data-testid="create-idea-spot-keep"
                disabled={busy || loading || empty}
                onClick={onKeep}
              >
                <IdeaStarIcon />
                <span className="glass-action__label">{labels.keep}</span>
              </button>
              <button
                ref={moreBtnRef}
                type="button"
                className="glass-action"
                data-testid="create-idea-more"
                aria-haspopup="menu"
                aria-expanded={moreOpen}
                disabled={busy}
                onClick={() => setMoreOpen((cur) => !cur)}
              >
                <IdeaDotsIcon />
                <span className="glass-action__label">{labels.more}</span>
              </button>
              <button
                type="button"
                className="glass-primary studio-idea-spot-execute"
                data-testid="create-idea-spot-execute"
                disabled={busy || loading || empty}
                onClick={onExecute}
              >
                <span className="glass-primary__label">{labels.execute}</span>
              </button>
            </div>
          </>
        )}
      </div>
      {moreOpen ? (
        <div
          ref={moreMenuRef}
          className="studio-idea-more-menu"
          role="menu"
          data-testid="create-idea-more-menu"
          aria-label={labels.more}
          onKeyDown={(event) => {
            if (event.key === 'Tab') {
              setMoreOpen(false)
              moreBtnRef.current?.focus()
              return
            }
            if (['ArrowUp', 'ArrowDown', 'Home', 'End'].includes(event.key)) {
              event.preventDefault()
              event.stopPropagation()
              focusMenuItem(event.currentTarget, event.key)
            }
          }}
        >
          {canOpenLeaves ? (
            <button
              type="button"
              role="menuitem"
              className="studio-idea-chrome-btn"
              data-testid="create-idea-leaves-expand"
              disabled={busy}
              onClick={() => {
                setMoreOpen(false)
                setLeavesOpen(true)
              }}
            >
              {labels.expand}
            </button>
          ) : null}
          <button
            type="button"
            role="menuitem"
            disabled={busy || loading || empty}
            onClick={() => {
              setMoreOpen(false)
              onFork()
            }}
          >
            {labels.fork}
          </button>
          <button
            type="button"
            role="menuitem"
            disabled={busy}
            onClick={() => {
              setMoreOpen(false)
              onOpenKit()
            }}
          >
            {labels.kit}
          </button>
          <button
            type="button"
            role="menuitem"
            disabled={busy}
            onClick={() => {
              setMoreOpen(false)
              onOpenKeeps()
            }}
          >
            {labels.keepList}
          </button>
        </div>
      ) : null}
      {leavesModal}
    </div>
  )
}
