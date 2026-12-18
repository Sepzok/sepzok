/** Studio composer marks. Stroke icons, currentColor. */

const common = {
  viewBox: '0 0 24 24',
  width: 22,
  height: 22,
  'aria-hidden': true as const,
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.8,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
}

export function ComposerMicIcon() {
  return (
    <svg {...common}>
      <rect x="9" y="3.5" width="6" height="10" rx="3" />
      <path d="M6.5 11.5a5.5 5.5 0 0 0 11 0" />
      <path d="M12 17v3.2" />
    </svg>
  )
}

export function ComposerKeyboardIcon() {
  return (
    <svg {...common}>
      <rect x="3.2" y="6.2" width="17.6" height="11.6" rx="2" />
      <path d="M7 10h.01M10 10h.01M13 10h.01M16 10h.01M8.5 13.2h7" />
    </svg>
  )
}

export function ComposerPlusIcon() {
  return (
    <svg {...common}>
      <circle cx="12" cy="12" r="8.2" />
      <path d="M12 8.4v7.2M8.4 12h7.2" />
    </svg>
  )
}

/**
 * Send: an up arrow inside the filled send disc (the messenger mark Android chat
 * apps and AI chat surfaces use). A bare thin arrow on a transparent button read
 * as "collapse"; the disc carries the meaning.
 */
export function ComposerSendIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="20"
      height="20"
      aria-hidden
      fill="none"
      stroke="currentColor"
      strokeWidth="2.3"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M12 19.2V5.4" />
      <path d="M6.1 11.3 12 5.4l5.9 5.9" />
    </svg>
  )
}

export function ComposerCameraIcon() {
  return (
    <svg {...common}>
      <path d="M8.1 7.1 9.2 5h5.6l1.1 2.1H19a1.8 1.8 0 0 1 1.8 1.8v8.3A1.8 1.8 0 0 1 19 19H5a1.8 1.8 0 0 1-1.8-1.8V8.9A1.8 1.8 0 0 1 5 7.1h3.1Z" />
      <circle cx="12" cy="13.1" r="3.15" />
    </svg>
  )
}
