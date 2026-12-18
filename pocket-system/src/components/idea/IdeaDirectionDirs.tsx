import { forwardRef, Fragment, useLayoutEffect, useRef, useState } from 'react'
import type { DirectionNode } from '../../lib/createGuide/directionTaxonomy/types.ts'
import { getDirectionNode } from '../../lib/createGuide/directionTaxonomy/index.ts'
import {
  directionKids,
  directionLabel,
  type IdeaL0Section,
} from '../../lib/createGuide/ideaDirectionBoard.ts'
import {
  ideaDirectionScopeHas,
  ideaScopeHasDescendant,
  type IdeaDirectionScope,
} from '../../lib/createGuide/ideaDirectionScope.ts'
import { IdeaCategoryIcon, IdeaChevronIcon } from './ideaBenchIcons.tsx'

export type IdeaDirectionDirLabels = {
  levelBack: string
  descendantPicked: string
  clearScope?: string
}

type Props = {
  locale: 'zh-CN' | 'en'
  sections: IdeaL0Section[]
  scope: IdeaDirectionScope
  busy: boolean
  labels: IdeaDirectionDirLabels
  onActiveL3: (l3Id: string | null) => void
  onToggleScope: (id: string) => void
  onClearScope?: () => void
}

function accessibleName(
  label: string,
  marked: boolean,
  picked: string,
): string | undefined {
  if (!marked) return undefined
  return `${label}（${picked}）`
}

function DescendantMark({ show }: { show: boolean }) {
  if (!show) return null
  return (
    <span
      className="studio-idea-descendant-mark"
      data-testid="create-idea-descendant-mark"
      aria-hidden="true"
    />
  )
}

export const IdeaDirectionDirs = forwardRef<HTMLDivElement, Props>(
  function IdeaDirectionDirs(
    {
      locale,
      sections,
      scope,
      busy,
      labels,
      onActiveL3,
      onToggleScope,
      onClearScope,
    },
    ref,
  ) {
    const [treeId, setTreeId] = useState(() => sections[0]?.root.id ?? '')
    const [parentId, setParentId] = useState(() => sections[0]?.root.id ?? '')
    const tree =
      sections.find((section) => section.root.id === treeId) ?? sections[0]
    const parent = getDirectionNode(parentId) ?? tree?.root ?? null
    const kids = parent ? directionKids(parent.id) : []
    const drilled = Boolean(parent && tree && parent.id !== tree.root.id)

    const tilesRef = useRef<HTMLDivElement>(null)
    const returnTo = useRef<string | null>(null)
    const focusFirst = useRef(false)

    useLayoutEffect(() => {
      const tiles = tilesRef.current
      if (!tiles) return
      const previous = returnTo.current
      returnTo.current = null
      if (previous) {
        const tile = Array.from(tiles.querySelectorAll('button')).find(
          (item) => item.dataset.scopeId === previous,
        )
        tile?.focus()
      } else if (focusFirst.current) {
        tiles.querySelector('button')?.focus()
      }
      focusFirst.current = false
    }, [parent?.id])

    const crumbs: DirectionNode[] = []
    if (drilled && parent && tree) {
      let cur: DirectionNode | undefined = parent
      while (cur && cur.id !== tree.root.id) {
        crumbs.unshift(cur)
        cur = cur.parentId ? getDirectionNode(cur.parentId) : undefined
      }
    }

    const openNode = (node: DirectionNode) => {
      setParentId(node.id)
      onActiveL3(node.depth === 3 ? node.id : null)
    }

    const goBack = () => {
      const upId = parent?.parentId
      if (!upId) return
      const up = getDirectionNode(upId)
      returnTo.current = parent.id
      setParentId(upId)
      onActiveL3(up?.depth === 3 ? up.id : null)
    }

    const pickTree = (rootId: string) => {
      if (rootId !== tree?.root.id) setTreeId(rootId)
      setParentId(rootId)
      onActiveL3(null)
    }

    const parentScoped = parent
      ? ideaDirectionScopeHas(scope, parent.id)
      : false
    const parentMarked = parent
      ? ideaScopeHasDescendant(scope, parent.id)
      : false
    const parentLabel = parent ? directionLabel(parent, locale) : ''

    return (
      <div
        ref={ref}
        className="studio-idea-dirs"
        data-testid="create-idea-dirs"
      >
        <div className="studio-idea-dir-chrome">
          <div className="studio-idea-dir-head">
            <div className="studio-idea-tree glass-seg glass-seg--sm">
              {sections.map((section) => {
                const current = section.root.id === tree?.root.id
                const marked = ideaScopeHasDescendant(scope, section.root.id)
                const scoped = ideaDirectionScopeHas(scope, section.root.id)
                const label = directionLabel(section.root, locale)
                const className = [
                  'studio-idea-tree-btn',
                  current ? 'is-on' : '',
                  scoped ? 'is-scoped' : '',
                ]
                  .filter(Boolean)
                  .join(' ')
                return (
                  <button
                    key={section.root.id}
                    type="button"
                    aria-current={current ? 'true' : undefined}
                    className={className}
                    data-testid="create-idea-tree"
                    data-scope-id={section.root.id}
                    data-scope-depth="0"
                    disabled={busy}
                    aria-label={accessibleName(
                      label,
                      marked,
                      labels.descendantPicked,
                    )}
                    onClick={() => pickTree(section.root.id)}
                  >
                    <span>{label}</span>
                    <DescendantMark show={marked} />
                  </button>
                )
              })}
            </div>
            {scope.ids.length > 0 && onClearScope && labels.clearScope ? (
              <button
                type="button"
                className="studio-idea-clear-btn glass-ghost"
                data-testid="create-idea-clear-scope"
                disabled={busy}
                onClick={onClearScope}
              >
                {labels.clearScope}
              </button>
            ) : null}
          </div>
          {drilled && parent ? (
            <div
              className="studio-idea-level glass-crumb"
              aria-label="breadcrumb"
            >
              <button
                type="button"
                className="studio-idea-level-back glass-crumb__back"
                data-testid="create-idea-level-back"
                aria-label={labels.levelBack}
                title={labels.levelBack}
                disabled={busy}
                onClick={goBack}
              >
                <IdeaChevronIcon dir="left" size={16} />
              </button>
              {crumbs.slice(0, -1).map((node) => (
                <Fragment key={node.id}>
                  <button
                    type="button"
                    className="studio-idea-crumb-btn glass-crumb__item"
                    data-testid="create-idea-crumb"
                    disabled={busy}
                    onClick={() => openNode(node)}
                  >
                    {directionLabel(node, locale)}
                  </button>
                  <i className="glass-crumb__sep" aria-hidden="true">
                    /
                  </i>
                </Fragment>
              ))}
              <button
                type="button"
                className={
                  parentScoped
                    ? 'studio-idea-level-name glass-crumb__current is-scoped'
                    : 'studio-idea-level-name glass-crumb__current'
                }
                data-testid="create-idea-scope"
                data-scope-id={parent.id}
                data-scope-depth={parent.depth}
                aria-pressed={parentScoped}
                disabled={busy}
                aria-label={accessibleName(
                  parentLabel,
                  parentMarked,
                  labels.descendantPicked,
                )}
                onClick={() => onToggleScope(parent.id)}
              >
                <span>{parentLabel}</span>
                <DescendantMark show={parentMarked} />
              </button>
            </div>
          ) : null}
        </div>
        <div
          className="studio-idea-tiles"
          data-testid="create-idea-tiles"
          ref={tilesRef}
          key={parent?.id}
          data-catalog={drilled ? undefined : tree?.root.tree}
          lang={locale}
          role="group"
          aria-label={parentLabel}
        >
          {kids.map((node) => {
            const leaf = directionKids(node.id).length === 0
            const scoped = ideaDirectionScopeHas(scope, node.id)
            const marked = ideaScopeHasDescendant(scope, node.id)
            const label = directionLabel(node, locale)
            return (
              <button
                key={node.id}
                type="button"
                className={
                  scoped
                    ? 'studio-idea-tile glass-chip is-on'
                    : 'studio-idea-tile glass-chip'
                }
                data-testid={leaf ? 'create-idea-scope' : 'create-idea-tile'}
                data-scope-id={node.id}
                data-scope-depth={node.depth}
                data-has-children={leaf ? '0' : '1'}
                aria-pressed={leaf || scoped ? scoped : undefined}
                disabled={busy}
                aria-label={accessibleName(
                  label,
                  marked,
                  labels.descendantPicked,
                )}
                onClick={(event) => {
                  if (leaf) return onToggleScope(node.id)
                  focusFirst.current = event.detail === 0
                  openNode(node)
                }}
              >
                {!drilled && node.tree === 'app' && (
                  <IdeaCategoryIcon category={node.labelZh} />
                )}
                <span className="studio-idea-tile-label">{label}</span>
                {!leaf && <IdeaChevronIcon dir="right" size={14} />}
                <DescendantMark show={marked} />
              </button>
            )
          })}
        </div>
      </div>
    )
  },
)
