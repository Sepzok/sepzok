import {
  Baby, BriefcaseBusiness, ChartNoAxesCombined, Clapperboard, Coffee,
  GraduationCap, HeartPulse, House, MapPin, MessagesSquare, Newspaper,
  ShieldCheck, Sparkles, Wrench, type LucideIcon,
} from 'lucide-react'
import type { ReactElement, ReactNode } from 'react'

/** Idea bench icons: one 24 grid outline set, shared stroke with the glass action keys. */
function Glyph({
  size = 20,
  children,
}: {
  size?: number
  children: ReactNode
}): ReactElement {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {children}
    </svg>
  )
}

export function IdeaShuffleIcon({ size }: { size?: number }): ReactElement {
  return (
    <Glyph size={size}>
      <path d="M4 7h3.2c1.6 0 3 .8 3.9 2.1l1.8 2.8c.9 1.3 2.3 2.1 3.9 2.1H20" />
      <path d="M4 17h3.2c1.6 0 3-.8 3.9-2.1M12.9 9.1c.9-1.3 2.3-2.1 3.9-2.1H20" />
      <path d="m18 5 2 2-2 2M18 15l2 2-2 2" />
    </Glyph>
  )
}

export function IdeaRefreshIcon({ size }: { size?: number }): ReactElement {
  return (
    <Glyph size={size}>
      <path d="M20 11a8 8 0 0 0-14.3-4.5L4 8.5" />
      <path d="M4 4v4.5h4.5" />
      <path d="M4 13a8 8 0 0 0 14.3 4.5L20 15.5" />
      <path d="M20 20v-4.5h-4.5" />
    </Glyph>
  )
}

export function IdeaStarIcon({ size }: { size?: number }): ReactElement {
  return (
    <Glyph size={size}>
      <path d="m12 3.8 2.5 5.1 5.6.8-4.1 4 1 5.6-5-2.7-5 2.7 1-5.6-4.1-4 5.6-.8z" />
    </Glyph>
  )
}

export function IdeaDotsIcon({ size }: { size?: number }): ReactElement {
  return (
    <Glyph size={size}>
      <circle cx="5.5" cy="12" r="1.1" fill="currentColor" />
      <circle cx="12" cy="12" r="1.1" fill="currentColor" />
      <circle cx="18.5" cy="12" r="1.1" fill="currentColor" />
    </Glyph>
  )
}

export function IdeaChevronIcon({
  size,
  dir,
}: {
  size?: number
  dir: 'up' | 'down' | 'left' | 'right'
}): ReactElement {
  return (
    <Glyph size={size}>
      {dir === 'up' ? <path d="m6 15 6-6 6 6" /> : null}
      {dir === 'down' ? <path d="m6 9 6 6 6-6" /> : null}
      {dir === 'right' ? <path d="m9 6 6 6-6 6" /> : null}
      {dir === 'left' ? <path d="m15 6-6 6 6 6" /> : null}
    </Glyph>
  )
}

const categoryIcons: Record<string, LucideIcon> = {
  工具: Wrench, 安全: ShieldCheck, 生活: Coffee, 家居: House, 出行: MapPin,
  健康: HeartPulse, 学习: GraduationCap, 办公: BriefcaseBusiness, 财经: ChartNoAxesCombined,
  育儿: Baby, 社交: MessagesSquare, 资讯: Newspaper, 创意: Sparkles, 娱乐: Clapperboard,
}

export function IdeaCategoryIcon({ category }: { category: string }) {
  const Icon = categoryIcons[category]
  return Icon ? <Icon size={18} strokeWidth={1.75} aria-hidden="true" /> : null
}

export function IdeaSparkIcon({ size }: { size?: number }): ReactElement {
  return (
    <Glyph size={size}>
      <path d="M12 3.5v4M12 16.5v4M3.5 12h4M16.5 12h4" />
      <path d="m6.3 6.3 2.4 2.4M15.3 15.3l2.4 2.4M17.7 6.3l-2.4 2.4M8.7 15.3l-2.4 2.4" />
    </Glyph>
  )
}

export function IdeaBulbIcon({ size }: { size?: number }): ReactElement {
  return (
    <Glyph size={size}>
      <path d="M9 17.5h6M10 20.5h4" />
      <path d="M12 3.5a5.5 5.5 0 0 0-3.2 9.97c.7.5 1.2 1.2 1.2 2.03h4c0-.83.5-1.53 1.2-2.03A5.5 5.5 0 0 0 12 3.5z" />
    </Glyph>
  )
}
