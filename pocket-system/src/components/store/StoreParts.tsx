import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { useT } from '../../lib/i18n/react'
import type { AppIcon } from '../../types'
import { AppIconBadge } from '../AppIconBadge'

/** 商店里的应用图标方块：有图标用图标，没有就用名称首字。 */
export function StoreMark({
  name,
  icon,
  size = 56,
  lazy = false,
}: {
  name: string
  icon?: AppIcon
  size?: number
  lazy?: boolean
}) {
  const letter = name.trim().charAt(0).toUpperCase() || '?'
  return (
    <div className="store-row-icon" aria-hidden>
      {icon ? (
        <AppIconBadge
          icon={icon}
          name={name}
          size={size}
          className="store-row-icon-badge"
          lazy={lazy}
        />
      ) : (
        <span className="store-row-icon-letter">{letter}</span>
      )}
    </div>
  )
}

export type StoreTagItem = string | { status: string } | false | null | undefined

/**
 * 一行标签：启用条件、联网要求等。
 * `{ status }` 是状态（可更新、更新中），用弱色圆角矩形，和按钮不同形。
 */
export function StoreTags({ items }: { items: StoreTagItem[] }) {
  const shown = items.filter((it): it is string | { status: string } =>
    typeof it === 'string' ? it.length > 0 : Boolean(it),
  )
  if (shown.length === 0) return null
  return (
    <span className="store-tags">
      {shown.map((it, i) => {
        const label = typeof it === 'string' ? it : it.status
        return (
          <span
            key={`${i}:${label}`}
            className={typeof it === 'string' ? 'store-tag' : 'store-tag store-tag--status'}
          >
            {label}
          </span>
        )
      })}
    </span>
  )
}

/**
 * 详情顶部卡片：图标 + 名称 + 副标题 + 可折叠说明 + 操作区。
 * 折叠开关固定在卡片右上角，展开收起时位置不动；说明是否溢出由布局量一次，
 * 没有溢出就不出现开关（开关位置是预留的，出现不会挤动其它内容）。
 */
export function StoreDetailHero({
  mark,
  title,
  description,
  subtitle,
  tags,
  actions,
}: {
  mark: ReactNode
  title: string
  description?: string
  subtitle: string
  tags?: StoreTagItem[]
  actions: ReactNode
}) {
  const t = useT()
  const text = description?.trim() ?? ''
  const descRef = useRef<HTMLParagraphElement>(null)
  const [open, setOpen] = useState(false)
  const [overflow, setOverflow] = useState(false)

  useLayoutEffect(() => {
    const el = descRef.current
    if (!el || open) return
    setOverflow(el.scrollHeight > el.clientHeight + 1)
  }, [text, open])

  useEffect(() => {
    if (!text) return
    const onResize = () => {
      const el = descRef.current
      if (!el || open) return
      setOverflow(el.scrollHeight > el.clientHeight + 1)
    }
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [text, open])

  const foldable = overflow || open
  return (
    <section className="store-detail-hero">
      <div className="store-detail-hero-head">
        {mark}
        <div className="library-app-detail-hero-body">
          <h2 className="library-app-detail-title">{title}</h2>
          <span className="store-detail-subtitle">{subtitle}</span>
        </div>
      </div>
      {foldable ? (
        <button
          type="button"
          className="store-detail-fold"
          aria-expanded={open}
          aria-label={
            open ? t('library.detail.descCollapse') : t('library.detail.descExpand')
          }
          onClick={() => setOpen((v) => !v)}
        >
          <svg
            viewBox="0 0 24 24"
            width="18"
            height="18"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden
          >
            <path d="M6 9l6 6 6-6" />
          </svg>
        </button>
      ) : null}
      {text ? (
        <p
          ref={descRef}
          className={`library-app-detail-desc${open ? ' is-open' : ''}`}
        >
          {text}
        </p>
      ) : null}
      {tags ? <StoreTags items={tags} /> : null}
      <div className="library-app-detail-actions">{actions}</div>
    </section>
  )
}
