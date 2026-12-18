/**
 * Mine / peer space menu — grid and multi-level list (same stack).
 * Layout switch lives on HostHomeInfoBar; folder up uses system back.
 * Folder depth changes slide horizontally like phone hierarchy navigation.
 * Mobile: long-press opens scoped conversation (chat-hold FSM).
 */
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type AnimationEvent,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from 'react'
import type { SpaceMenuRow } from '../../../../src/lib/mineBridge.ts'
import { minePeerMenuDrillDir } from '../../../../src/lib/minePeerMenuDrill.ts'
import {
  loadHostUiMotion,
  resolveHostLauncherTransitionMs,
  subscribeHostUiMotion,
} from '../../../../src/lib/hostUiMotion.ts'
import { isHostUiMobile } from '../../../../src/lib/hostUiKind.ts'
import type { ChatHoldTarget } from '../../../../src/lib/mobile/chatHoldGesture.ts'
import {
  publishHomeChatHoldTarget,
  readHomeChatHoldTarget,
} from '../../../../src/lib/mobile/homeChatHoldTarget.ts'
import {
  spaceMenuFolderScope,
  spaceMenuLeafScope,
  spaceMenuParentScope,
} from '../../../../src/lib/mobile/spaceMenuScope.ts'
import {
  chatHoldConsumeClick,
  startChatHoldFromPointer,
} from '../../../../src/components/ChatHoldOverlay'

export type MinePeerMenuLayout = 'grid' | 'list'

export type MinePeerMenuGridProps = {
  menus: SpaceMenuRow[]
  menuStack: string[]
  layout: MinePeerMenuLayout
  emptyLabel: string
  onOpenFolder: (menuId: string) => void
  onOpenLeaf?: (menuId: string) => void
  /** Peer space id for sv:group bind keys. */
  spaceId?: string | null
  /** Peer disk cwd; missing → long-press fails visibly. */
  spacePath?: string | null
  /** Mine peer origin — long-press conversation runs on the node. */
  peerOrigin?: string | null
  /** phone_host slot for node coding; default sepzok.workspace */
  workspaceSlot?: string | null
}

type PaneSnapshot = {
  key: string
  parent: string | null
  children: SpaceMenuRow[]
}

function glyph(title: string): string {
  const t = String(title || '').trim()
  return t ? t.slice(0, 1) : '?'
}

function hueFor(id: string): string {
  let h = 0
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0
  return `hsl(${h % 360} 42% 42%)`
}

function stackKey(stack: string[]): string {
  return stack.length ? stack.join('\0') : ''
}

function childrenFor(
  menus: SpaceMenuRow[],
  menuStack: string[],
): SpaceMenuRow[] {
  const menuParent = menuStack.length ? menuStack[menuStack.length - 1] : null
  return menus
    .filter((m) => (m.parent || null) === menuParent)
    .slice()
    .sort(
      (a, b) =>
        (a.sequence || 0) - (b.sequence || 0) || a.id.localeCompare(b.id),
    )
}

function snapshotFor(
  menus: SpaceMenuRow[],
  menuStack: string[],
): PaneSnapshot {
  return {
    key: stackKey(menuStack),
    parent: menuStack.length ? menuStack[menuStack.length - 1]! : null,
    children: childrenFor(menus, menuStack),
  }
}

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false
  }
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches
  } catch {
    return false
  }
}

function resolveMenuHoldTarget(
  m: SpaceMenuRow,
  menus: SpaceMenuRow[],
  spaceId: string | null | undefined,
  spacePath: string | null | undefined,
  peerOrigin?: string | null,
  workspaceSlot?: string | null,
):
  | { ok: true; target: ChatHoldTarget }
  | { ok: false; reason: string } {
  const folder = menus.some((x) => x.parent === m.id) || !m.actionId
  const result = folder
    ? spaceMenuFolderScope({
        spaceId,
        menuId: m.id,
        spacePath,
        title: m.title,
      })
    : spaceMenuLeafScope({
        actionId: m.actionId,
        spacePath,
        title: m.title,
      })
  if (result.ok === false) return { ok: false, reason: result.reason }
  const origin = String(peerOrigin || '').trim()
  const sid = String(spaceId || '').trim()
  const slot = String(workspaceSlot || '').trim()
  return {
    ok: true,
    target: {
      kind: 'sv',
      scopeKey: result.scopeKey,
      spacePath: result.spacePath,
      ...(result.title ? { title: result.title } : {}),
      ...(origin ? { peerOrigin: origin } : {}),
      ...(sid ? { spaceId: sid } : {}),
      ...(slot ? { workspaceSlot: slot } : {}),
    },
  }
}

function PaneBody({
  snap,
  layout,
  emptyLabel,
  menus,
  spaceId,
  spacePath,
  peerOrigin,
  workspaceSlot,
  onOpenFolder,
  onOpenLeaf,
}: {
  snap: PaneSnapshot
  layout: MinePeerMenuLayout
  emptyLabel: string
  menus: SpaceMenuRow[]
  spaceId?: string | null
  spacePath?: string | null
  peerOrigin?: string | null
  workspaceSlot?: string | null
  onOpenFolder: (menuId: string) => void
  onOpenLeaf?: (menuId: string) => void
}): ReactNode {
  const chatHold = isHostUiMobile()

  function open(m: SpaceMenuRow) {
    if (chatHold && chatHoldConsumeClick()) return
    const folder = menus.some((x) => x.parent === m.id) || !m.actionId
    if (folder) onOpenFolder(m.id)
    else onOpenLeaf?.(m.id)
  }

  function onItemPointerDown(e: ReactPointerEvent, m: SpaceMenuRow) {
    if (!chatHold) return
    const resolved = resolveMenuHoldTarget(
      m,
      menus,
      spaceId,
      spacePath,
      peerOrigin,
      workspaceSlot,
    )
    if (resolved.ok) startChatHoldFromPointer(e, resolved.target)
  }

  if (snap.children.length === 0) {
    return (
      <p className="linked-home-empty" data-testid="linked-grid-empty">
        {emptyLabel}
      </p>
    )
  }

  if (layout === 'list') {
    return (
      <ul className="mine-peer-menu-list" data-testid="mine-peer-menu-list">
        {snap.children.map((m) => {
          const folder = menus.some((x) => x.parent === m.id) || !m.actionId
          return (
            <li key={m.id}>
              <button
                type="button"
                className="mine-peer-menu-list-row"
                data-testid="mine-peer-menu-item"
                data-menu-id={m.id}
                data-drill={folder ? 'true' : 'false'}
                onClick={() => open(m)}
                onPointerDown={(e) => onItemPointerDown(e, m)}
                onContextMenu={
                  chatHold
                    ? (ev) => {
                        ev.preventDefault()
                      }
                    : undefined
                }
              >
                <span className="mine-peer-menu-list-label">{m.title}</span>
                {folder ? <span aria-hidden="true">›</span> : null}
              </button>
            </li>
          )
        })}
      </ul>
    )
  }

  return (
    <ul className="mine-peer-menu-tiles" data-testid="mine-peer-menu-tiles">
      {snap.children.map((m) => {
        const folder = menus.some((x) => x.parent === m.id) || !m.actionId
        return (
          <li key={m.id}>
            <button
              type="button"
              className="mine-peer-menu-tile"
              data-testid="mine-peer-menu-item"
              data-menu-id={m.id}
              data-folder={folder ? 'true' : 'false'}
              onClick={() => open(m)}
              onPointerDown={(e) => onItemPointerDown(e, m)}
              onContextMenu={
                chatHold
                  ? (ev) => {
                      ev.preventDefault()
                    }
                  : undefined
              }
            >
              <span
                className="mine-peer-menu-glyph"
                style={{ background: hueFor(m.id) }}
                aria-hidden="true"
              >
                {glyph(m.title)}
              </span>
              <span className="mine-peer-menu-label">{m.title}</span>
            </button>
          </li>
        )
      })}
    </ul>
  )
}

export function MinePeerMenuGrid({
  menus,
  menuStack,
  layout,
  emptyLabel,
  onOpenFolder,
  onOpenLeaf,
  spaceId = null,
  spacePath = null,
  peerOrigin = null,
  workspaceSlot = null,
}: MinePeerMenuGridProps) {
  const [current, setCurrent] = useState<PaneSnapshot>(() =>
    snapshotFor(menus, menuStack),
  )
  const [leaving, setLeaving] = useState<PaneSnapshot | null>(null)
  const [dir, setDir] = useState<'forward' | 'back' | null>(null)
  const [motionMs, setMotionMs] = useState(() =>
    resolveHostLauncherTransitionMs({
      speed: loadHostUiMotion(),
      reducedMotion: prefersReducedMotion(),
    }),
  )

  const stackLenRef = useRef(menuStack.length)
  const currentRef = useRef(current)
  currentRef.current = current
  const settleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    const sync = () => {
      setMotionMs(
        resolveHostLauncherTransitionMs({
          speed: loadHostUiMotion(),
          reducedMotion: prefersReducedMotion(),
        }),
      )
    }
    sync()
    return subscribeHostUiMotion(sync)
  }, [])

  const settle = () => {
    if (settleTimerRef.current) {
      clearTimeout(settleTimerRef.current)
      settleTimerRef.current = null
    }
    setLeaving(null)
    setDir(null)
  }

  useLayoutEffect(() => {
    const next = snapshotFor(menus, menuStack)
    const prevLen = stackLenRef.current
    const nextLen = menuStack.length
    stackLenRef.current = nextLen

    if (next.key === currentRef.current.key) {
      // Same folder: refresh rows without slide (menu payload may change).
      setCurrent(next)
      return
    }

    const drill = minePeerMenuDrillDir(prevLen, nextLen)
    const ms = resolveHostLauncherTransitionMs({
      speed: loadHostUiMotion(),
      reducedMotion: prefersReducedMotion(),
    })

    if (drill === 'none' || ms <= 0) {
      if (settleTimerRef.current) {
        clearTimeout(settleTimerRef.current)
        settleTimerRef.current = null
      }
      setLeaving(null)
      setDir(null)
      setCurrent(next)
      return
    }

    setLeaving(currentRef.current)
    setCurrent(next)
    setDir(drill)
    if (settleTimerRef.current) clearTimeout(settleTimerRef.current)
    settleTimerRef.current = setTimeout(settle, ms + 80)
  }, [menus, menuStack])

  useEffect(() => {
    return () => {
      if (settleTimerRef.current) clearTimeout(settleTimerRef.current)
    }
  }, [])

  const onPaneAnimationEnd = (event: AnimationEvent<HTMLDivElement>) => {
    const name = event.animationName || ''
    if (!name.includes('mine-peer-menu-')) return
    if (event.target !== event.currentTarget) return
    settle()
  }

  const transitioning = Boolean(leaving && dir)
  const stageStyle = {
    ['--mine-peer-menu-ms' as string]: `${motionMs}ms`,
  } as CSSProperties

  useEffect(() => {
    if (!isHostUiMobile()) {
      publishHomeChatHoldTarget(null)
      return () => publishHomeChatHoldTarget(null)
    }
    const parent = spaceMenuParentScope({
      menuStack,
      spaceId,
      spacePath,
    })
    if ('kind' in parent) {
      publishHomeChatHoldTarget({ kind: 'voice' })
      return () => publishHomeChatHoldTarget(null)
    }
    if (parent.ok) {
      const origin = String(peerOrigin || '').trim()
      const sid = String(spaceId || '').trim()
      const slot = String(workspaceSlot || '').trim()
      publishHomeChatHoldTarget({
        kind: 'sv',
        scopeKey: parent.scopeKey,
        spacePath: parent.spacePath,
        ...(parent.title ? { title: parent.title } : {}),
        ...(origin ? { peerOrigin: origin } : {}),
        ...(sid ? { spaceId: sid } : {}),
        ...(slot ? { workspaceSlot: slot } : {}),
      })
      return () => publishHomeChatHoldTarget(null)
    }
    publishHomeChatHoldTarget({ kind: 'voice' })
    return () => publishHomeChatHoldTarget(null)
  }, [menuStack, spaceId, spacePath, peerOrigin, workspaceSlot])

  return (
    <div
      className="mine-peer-menu-grid"
      data-testid="mine-peer-menu-grid"
      data-space-menu-home="true"
      data-layout={layout}
    >
      <div
        className="mine-peer-menu-stage"
        data-testid="mine-peer-menu-stage"
        onPointerDown={(e) => {
          if (!isHostUiMobile() || e.button !== 0) return
          const el = e.target
          if (!(el instanceof Element)) return
          if (el.closest('button, a, input, textarea')) return
          startChatHoldFromPointer(e, readHomeChatHoldTarget())
        }}
        data-dir={transitioning ? dir : undefined}
        data-transitioning={transitioning ? 'true' : 'false'}
        style={stageStyle}
      >
        {leaving && dir ? (
          <div
            className="mine-peer-menu-pane is-leaving"
            data-dir={dir}
            data-pane-key={leaving.key}
            aria-hidden="true"
            // @ts-expect-error React 类型尚未带上 inert；运行时 DOM 支持
            inert=""
          >
            <PaneBody
              snap={leaving}
              layout={layout}
              emptyLabel={emptyLabel}
              menus={menus}
              spaceId={spaceId}
              spacePath={spacePath}
              peerOrigin={peerOrigin}
              workspaceSlot={workspaceSlot}
              onOpenFolder={() => {}}
              onOpenLeaf={undefined}
            />
          </div>
        ) : null}
        <div
          className={
            transitioning
              ? 'mine-peer-menu-pane is-entering'
              : 'mine-peer-menu-pane'
          }
          data-dir={transitioning ? dir ?? undefined : undefined}
          data-pane-key={current.key}
          onAnimationEnd={transitioning ? onPaneAnimationEnd : undefined}
        >
          <PaneBody
            snap={current}
            layout={layout}
            emptyLabel={emptyLabel}
            menus={menus}
            spaceId={spaceId}
            spacePath={spacePath}
            peerOrigin={peerOrigin}
            workspaceSlot={workspaceSlot}
            onOpenFolder={onOpenFolder}
            onOpenLeaf={onOpenLeaf}
          />
        </div>
      </div>
    </div>
  )
}
