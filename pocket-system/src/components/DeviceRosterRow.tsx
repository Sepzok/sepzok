import type { ReactNode } from 'react'

/** Shared device name row for the home menu, settings list, and pick sheet. */
export function DeviceRosterRow({
  name,
  sub,
  nameTestId,
  nameClassName,
  offline,
  statusTestId,
  trailing,
  className,
}: {
  name: string
  sub?: string
  nameTestId?: string
  nameClassName?: string
  offline?: boolean
  statusTestId?: string
  trailing?: ReactNode
  className?: string
}) {
  return (
    <span className={['device-roster-row', className].filter(Boolean).join(' ')}>
      <span
        className="device-roster-icon"
        data-testid={statusTestId}
        data-offline={offline === undefined ? undefined : offline ? '1' : '0'}
        aria-hidden
      >
        <svg
          width="22"
          height="22"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M11 16H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h13a2 2 0 0 1 2 2v1M9 16v4m-3 0h5" />
          <rect x="14" y="10" width="8" height="11" rx="1.8" />
          <path d="M17.5 18.5h1" />
        </svg>
      </span>
      <span className="device-roster-text">
        <span className={nameClassName} data-testid={nameTestId} dir="auto">
          {name}
        </span>
        {sub ? <span className="home-device-menu-row-sub">{sub}</span> : null}
      </span>
      {trailing}
    </span>
  )
}
