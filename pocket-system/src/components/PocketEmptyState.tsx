import { useEffect, useMemo, useState } from 'react'
import { Button } from './Button'
import { emptyDaySeed, pickEmptyLine } from '../lib/emptyPocket.ts'
import '../styles/empty-pocket.css'

export type EmptyPocketAction = {
  label: string
  onClick: () => void
}

interface Props {
  title: string
  body: string
  lines?: readonly string[]
  primary?: EmptyPocketAction
  secondary?: EmptyPocketAction
  /** Extra work when the empty canvas is nudged (create: pull a lucky idea). */
  onPocketAction?: () => void
  /** Parent increments this when another control should advance empty lines. */
  nudge?: number
  variant?: 'page' | 'create'
}

export function PocketEmptyState({
  title,
  body,
  lines = [],
  primary,
  secondary,
  onPocketAction,
  nudge = 0,
  variant = 'page',
}: Props) {
  const [taps, setTaps] = useState(0)
  const seed = useMemo(() => emptyDaySeed(), [])
  const line = taps > 0 ? pickEmptyLine(lines, seed, taps) : ''

  useEffect(() => {
    if (nudge <= 0) return
    setTaps((prev) => Math.max(prev, nudge))
    onPocketAction?.()
  }, [nudge, onPocketAction])

  return (
    <div
      className={`empty-pocket is-popped${
        variant === 'create' ? ' empty-pocket--create' : ''
      }`}
    >
      <div className="empty-pocket-copy">
        <h2 className="empty-pocket-title">{title}</h2>
        <p className="empty-pocket-body">{body}</p>
        {line ? (
          <p className="empty-pocket-line" aria-live="polite">
            {line}
          </p>
        ) : null}
      </div>
      {primary || secondary ? (
        <div className="host-action-bar empty-pocket-actions">
          {primary ? (
            <Button variant="primary" onClick={primary.onClick}>
              {primary.label}
            </Button>
          ) : null}
          {secondary ? (
            <Button variant="ghost" onClick={secondary.onClick}>
              {secondary.label}
            </Button>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}
