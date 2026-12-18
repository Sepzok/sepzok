import type { ReactNode } from 'react'
import { PageBackButton } from './PageBackButton'

interface Props {
  title: string
  /** @deprecated Kept for call-site compat; the button uses the shared back label. */
  backLabel?: string
  onBack: () => void
  /** Extra classes on the scroll body (e.g. stack fill without :has). */
  bodyClassName?: string
  children: ReactNode
}

export function SettingsSubPage({
  title,
  onBack,
  bodyClassName,
  children,
}: Props) {
  return (
    <div className="settings-subpage">
      <header className="host-page-head host-page-head-back settings-nav-bar">
        <PageBackButton onClick={onBack} />
        <h1 className="host-page-title settings-nav-bar-title">{title}</h1>
        <span className="settings-nav-bar-spacer" aria-hidden="true" />
      </header>
      <div
        className={['settings-subpage-body', bodyClassName]
          .filter(Boolean)
          .join(' ')}
      >
        {children}
      </div>
    </div>
  )
}
