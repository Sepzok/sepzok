import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Ico, ic } from './icons'

export function Act(props: {
  label: string
  icon: ReactNode
  pressed?: boolean
  disabled?: boolean
  onClick?: () => void
}) {
  return (
    <button
      type="button"
      className="act"
      aria-pressed={props.pressed}
      disabled={props.disabled}
      onClick={props.onClick}
    >
      {props.icon}
      <span>{props.label}</span>
    </button>
  )
}

export function ActionBar(props: {
  label: string
  overlay?: ReactNode | true
  onBack?: () => void
  children: ReactNode
}) {
  const scroller = useRef<HTMLDivElement>(null)
  const [scrolled, setScrolled] = useState(false)
  const overlay = props.overlay !== undefined && props.overlay !== false
  const overlayTools = props.overlay === true ? null : props.overlay

  useEffect(() => {
    const el = scroller.current
    if (!el || overlay) {
      setScrolled(false)
      return
    }
    const sync = () => setScrolled(el.scrollLeft > 8)
    sync()
    el.addEventListener('scroll', sync, { passive: true })
    return () => el.removeEventListener('scroll', sync)
  }, [overlay, props.children])

  function goStart() {
    scroller.current?.scrollTo({ left: 0, behavior: 'smooth' })
  }

  return (
    <div className={`actbar${overlay ? ' is-overlay' : ''}${scrolled ? ' is-scrolled' : ''}`} role="toolbar" aria-label={props.label}>
      {overlay ? (
        <button type="button" className="actbar-back" onClick={props.onBack} aria-label="返回">
          <Ico d={ic.back} />
        </button>
      ) : null}
      {!overlay && scrolled ? (
        <button type="button" className="actbar-back" onClick={goStart} aria-label="回到开头">
          <Ico d={ic.back} />
        </button>
      ) : null}
      {overlay ? (
        overlayTools ? <div className="actbar-scroll">{overlayTools}</div> : null
      ) : (
        <div className="actbar-scroll" ref={scroller}>
          {props.children}
        </div>
      )}
    </div>
  )
}
