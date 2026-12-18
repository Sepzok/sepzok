import type { ReactElement, ReactNode } from 'react'

/**
 * Create foot keys share one outline set: 24 grid, 1.75 stroke, round caps.
 * Mixed filled/outline glyphs read as unrelated controls on a five-key bar.
 */
function KeyIcon({ children }: { children: ReactNode }): ReactElement {
  return (
    <svg
      width="20"
      height="20"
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

export function ChatPageIcon() {
  return (
    <KeyIcon>
      <path d="M6 4.5h12a2.5 2.5 0 0 1 2.5 2.5v7a2.5 2.5 0 0 1-2.5 2.5h-6.2L8 19.5v-3H6A2.5 2.5 0 0 1 3.5 14V7A2.5 2.5 0 0 1 6 4.5z" />
      <path d="M8.5 9.5h7M8.5 12.5h4" />
    </KeyIcon>
  )
}

export function IdeaPageIcon() {
  return (
    <KeyIcon>
      <path d="M9 17.5h6M10 20.5h4" />
      <path d="M12 3.5a5.5 5.5 0 0 0-3.2 9.97c.7.5 1.2 1.2 1.2 2.03h4c0-.83.5-1.53 1.2-2.03A5.5 5.5 0 0 0 12 3.5z" />
    </KeyIcon>
  )
}

export function PlanPageIcon() {
  return (
    <KeyIcon>
      <rect x="4.5" y="3.5" width="15" height="17" rx="2.5" />
      <path d="M8.5 8.5h7M8.5 12h7M8.5 15.5h4" />
    </KeyIcon>
  )
}

export function RunPageIcon() {
  return (
    <KeyIcon>
      <path d="M8 5.8v12.4a.8.8 0 0 0 1.2.7l9.6-6.2a.8.8 0 0 0 0-1.4L9.2 5.1A.8.8 0 0 0 8 5.8z" />
    </KeyIcon>
  )
}

export function PreviewPageIcon(): ReactElement {
  return (
    <KeyIcon>
      <path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" />
      <circle cx="12" cy="12" r="2.75" />
    </KeyIcon>
  )
}

export function MakePageIcon(): ReactElement {
  return (
    <KeyIcon>
      <path d="M12 3.5l8.5 4.3-8.5 4.3-8.5-4.3z" />
      <path d="M3.5 12.2l8.5 4.3 8.5-4.3" />
      <path d="M3.5 16.4l8.5 4.1 8.5-4.1" />
    </KeyIcon>
  )
}

export function HistoryPageIcon(): ReactElement {
  return (
    <KeyIcon>
      <path d="M3.5 12a8.5 8.5 0 1 0 2.6-6.1" />
      <path d="M3.5 4.5v4.2h4.2" />
      <path d="M12 7.8V12l2.8 1.8" />
    </KeyIcon>
  )
}
