import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type PointerEventHandler,
  type ReactNode,
} from 'react'

const DEFAULT_OVERSCAN = 6

/**
 * Fixed-row-height windowed list for host chat / archive rows.
 * Only mounts items in the viewport (+ overscan); spacer keeps scroll height.
 */
export function VirtualHostList<T>({
  items,
  rowHeight,
  overscan = DEFAULT_OVERSCAN,
  className,
  getKey,
  renderItem,
  onPointerDownCapture,
  childrenBefore,
  childrenAfter,
}: {
  items: readonly T[]
  rowHeight: number
  overscan?: number
  className?: string
  getKey: (item: T, index: number) => string
  renderItem: (item: T, index: number) => ReactNode
  onPointerDownCapture?: PointerEventHandler<HTMLDivElement>
  childrenBefore?: ReactNode
  childrenAfter?: ReactNode
}) {
  const rootRef = useRef<HTMLDivElement | null>(null)
  const [range, setRange] = useState({ start: 0, end: Math.min(items.length, 24) })

  const measure = useCallback(() => {
    const el = rootRef.current
    if (!el) return
    const scrollParent = findScrollParent(el)
    const viewportH =
      scrollParent && scrollParent !== document.documentElement
        ? scrollParent.clientHeight
        : window.innerHeight
    const top =
      scrollParent && scrollParent !== document.documentElement
        ? Math.max(0, el.getBoundingClientRect().top - scrollParent.getBoundingClientRect().top)
        : Math.max(0, el.getBoundingClientRect().top)
    // When the list itself is not the scroller, use how far the list top has
    // moved above the viewport / scroll parent.
    const scrollOffset =
      scrollParent && scrollParent !== document.documentElement
        ? Math.max(0, -top + 0)
        : Math.max(0, -el.getBoundingClientRect().top)

    // Prefer scrollTop relative to list when list is inside a scrolling pane.
    let offset = 0
    if (scrollParent && scrollParent !== document.documentElement) {
      const listTopInParent =
        el.getBoundingClientRect().top -
        scrollParent.getBoundingClientRect().top +
        scrollParent.scrollTop
      offset = Math.max(0, scrollParent.scrollTop - listTopInParent)
    } else {
      offset = scrollOffset
    }

    const start = Math.max(0, Math.floor(offset / rowHeight) - overscan)
    const visible = Math.ceil(viewportH / rowHeight) + overscan * 2
    const end = Math.min(items.length, start + visible)
    setRange((prev) =>
      prev.start === start && prev.end === end ? prev : { start, end },
    )
  }, [items.length, overscan, rowHeight])

  useLayoutEffect(() => {
    measure()
  }, [measure, items.length])

  useEffect(() => {
    const el = rootRef.current
    if (!el) return
    const scrollParent = findScrollParent(el)
    const onScroll = () => measure()
    const target =
      scrollParent && scrollParent !== document.documentElement
        ? scrollParent
        : window
    target.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onScroll)
    return () => {
      target.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onScroll)
    }
  }, [measure])

  const start = Math.min(range.start, items.length)
  const end = Math.min(range.end, items.length)
  const topPad = start * rowHeight
  const bottomPad = Math.max(0, (items.length - end) * rowHeight)
  const slice = items.slice(start, end)

  return (
    <div
      ref={rootRef}
      className={className}
      onPointerDownCapture={onPointerDownCapture}
      data-virtual-host-list=""
      data-virtual-count={items.length}
      data-virtual-start={start}
      data-virtual-end={end}
    >
      {childrenBefore}
      {topPad > 0 ? (
        <div
          aria-hidden
          className="virtual-host-list-spacer"
          style={{ height: topPad }}
        />
      ) : null}
      {slice.map((item, i) => {
        const index = start + i
        return (
          <div
            key={getKey(item, index)}
            className="virtual-host-list-row"
            style={{ minHeight: rowHeight }}
          >
            {renderItem(item, index)}
          </div>
        )
      })}
      {bottomPad > 0 ? (
        <div
          aria-hidden
          className="virtual-host-list-spacer"
          style={{ height: bottomPad }}
        />
      ) : null}
      {childrenAfter}
    </div>
  )
}

function findScrollParent(el: HTMLElement): HTMLElement | null {
  let cur: HTMLElement | null = el.parentElement
  while (cur) {
    const style = getComputedStyle(cur)
    const oy = style.overflowY
    if (
      (oy === 'auto' || oy === 'scroll' || oy === 'overlay') &&
      cur.scrollHeight > cur.clientHeight
    ) {
      return cur
    }
    cur = cur.parentElement
  }
  return document.documentElement
}
