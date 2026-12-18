export function SearchIcon({ size = 20 }: { size?: number }) {
  return (
    <svg
      className="library-search-icon"
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <circle cx="11" cy="11" r="6.2" />
      <path d="M16 16.5 20 20.5" />
    </svg>
  )
}

/** Peer menu: list layout. */
export function MenuListIcon({ size = 16 }: { size?: number }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d="M8 7h11" />
      <path d="M8 12h11" />
      <path d="M8 17h11" />
      <circle cx="5" cy="7" r="1" fill="currentColor" stroke="none" />
      <circle cx="5" cy="12" r="1" fill="currentColor" stroke="none" />
      <circle cx="5" cy="17" r="1" fill="currentColor" stroke="none" />
    </svg>
  )
}

/** Home browse: category / groups pages. */
export function BrowseCategoryIcon({ size = 18 }: { size?: number }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <rect x="4.5" y="4.5" width="6" height="6" rx="1.2" />
      <rect x="13.5" y="4.5" width="6" height="6" rx="1.2" />
      <rect x="4.5" y="13.5" width="6" height="6" rx="1.2" />
      <rect x="13.5" y="13.5" width="6" height="6" rx="1.2" />
    </svg>
  )
}

/** Home browse: recent / time order. */
export function BrowseChronoIcon({ size = 18 }: { size?: number }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <circle cx="12" cy="12" r="7.2" />
      <path d="M12 8.2v4.2l2.8 1.6" />
    </svg>
  )
}

export function ScanQrIcon({ size = 22 }: { size?: number }) {
  return (
    <svg
      className="library-search-icon"
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d="M7 4H5a1 1 0 0 0-1 1v2" />
      <path d="M17 4h2a1 1 0 0 1 1 1v2" />
      <path d="M7 20H5a1 1 0 0 1-1-1v-2" />
      <path d="M17 20h2a1 1 0 0 0 1-1v-2" />
      <rect x="9" y="9" width="6" height="6" rx="1" />
    </svg>
  )
}

/** Show my pairing code (QR block). */
export function QrCodeIcon({ size = 22 }: { size?: number }) {
  return (
    <svg
      className="library-search-icon"
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <rect x="4" y="4" width="6" height="6" rx="1" />
      <rect x="14" y="4" width="6" height="6" rx="1" />
      <rect x="4" y="14" width="6" height="6" rx="1" />
      <path d="M14 14h2.5v2.5H14z" />
      <path d="M19 14v1" />
      <path d="M14 19h1" />
      <path d="M18 18.5h2" />
    </svg>
  )
}

/** Nearby peer discovered over Bluetooth. */
export function BleDiscoverIcon({ size = 14 }: { size?: number }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d="M7 7l10 10-5 5V2l5 5L7 17" />
    </svg>
  )
}

/** Nearby peer discovered over Wi‑Fi / LAN multicast. */
export function WifiDiscoverIcon({ size = 14 }: { size?: number }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d="M5 12.5a9 9 0 0 1 14 0" />
      <path d="M8.5 15.5a5 5 0 0 1 7 0" />
      <circle cx="12" cy="19" r="1.2" fill="currentColor" stroke="none" />
    </svg>
  )
}

export function PlusIcon({ size = 22 }: { size?: number }) {
  return (
    <svg
      className="library-search-icon"
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d="M12 5.5v13" />
      <path d="M5.5 12h13" />
    </svg>
  )
}

export function EyeIcon({ size = 20 }: { size?: number }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d="M2.2 12s3.3-6.2 9.8-6.2S21.8 12 21.8 12s-3.3 6.2-9.8 6.2S2.2 12 2.2 12Z" />
      <circle cx="12" cy="12" r="2.4" />
    </svg>
  )
}

export function EyeOffIcon({ size = 20 }: { size?: number }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d="M3.2 3.2 20.8 20.8" />
      <path d="M9.6 5.3A9.6 9.6 0 0 1 12 5.8c6.5 0 9.8 6.2 9.8 6.2a16 16 0 0 1-3.4 3.8" />
      <path d="M6.7 7.6A15.7 15.7 0 0 0 2.2 12s3.3 6.2 9.8 6.2c1.2 0 2.3-.2 3.3-.5" />
      <path d="M10.4 10.6a2.4 2.4 0 0 0 3.1 3.1" />
    </svg>
  )
}

function strokeIconProps(size: number) {
  return {
    viewBox: '0 0 24 24',
    width: size,
    height: size,
    fill: 'none' as const,
    stroke: 'currentColor',
    strokeWidth: 1.8,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    'aria-hidden': true as const,
  }
}

/** Picture-in-picture: small window over a larger frame. */
export function PreviewPipIcon({ size = 18 }: { size?: number }) {
  return (
    <svg {...strokeIconProps(size)}>
      <rect x="3.5" y="5" width="17" height="14" rx="2" />
      <rect x="11" y="11.5" width="7" height="5.5" rx="1" />
    </svg>
  )
}

/** Collapse / hide the floating preview. */
export function PreviewCollapseIcon({ size = 18 }: { size?: number }) {
  return (
    <svg {...strokeIconProps(size)}>
      <path d="M6 10h12" />
      <path d="M8 14h8" />
    </svg>
  )
}

export function PreviewFullscreenIcon({ size = 18 }: { size?: number }) {
  return (
    <svg {...strokeIconProps(size)}>
      <path d="M8 5H5v3" />
      <path d="M16 5h3v3" />
      <path d="M5 16v3h3" />
      <path d="M19 16v3h-3" />
    </svg>
  )
}

export function PreviewExitFullscreenIcon({ size = 18 }: { size?: number }) {
  return (
    <svg {...strokeIconProps(size)}>
      <path d="M8 5v3H5" />
      <path d="M16 5v3h3" />
      <path d="M5 16h3v3" />
      <path d="M19 16h-3v3" />
    </svg>
  )
}

export function MoreDotsIcon({ size = 22 }: { size?: number }) {
  return (
    <svg
      className="library-search-icon"
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="currentColor"
      aria-hidden
    >
      <circle cx="6" cy="12" r="1.7" />
      <circle cx="12" cy="12" r="1.7" />
      <circle cx="18" cy="12" r="1.7" />
    </svg>
  )
}

/** Desktop phone chrome: reload light app. */
export function RefreshIcon({ size = 16 }: { size?: number }) {
  return (
    <svg {...strokeIconProps(size)}>
      <path d="M4.5 12a7.5 7.5 0 0 1 12.7-5.4" />
      <path d="M17.2 4.8v3.6h-3.6" />
      <path d="M19.5 12a7.5 7.5 0 0 1-12.7 5.4" />
      <path d="M6.8 19.2v-3.6h3.6" />
    </svg>
  )
}

/** Desktop phone chrome: edit / AI develop. */
export function PencilEditIcon({ size = 16 }: { size?: number }) {
  return (
    <svg {...strokeIconProps(size)}>
      <path d="M12.5 5.5 18.5 11.5" />
      <path d="M5 19.5 6.2 14.8 15.8 5.2a1.7 1.7 0 0 1 2.4 0l.6.6a1.7 1.7 0 0 1 0 2.4L9.2 17.8 5 19.5Z" />
    </svg>
  )
}

/** Home info bar: open device menu (stroke only, no plate). */
export function DevicesIcon({ size = 18 }: { size?: number }) {
  return (
    <svg {...strokeIconProps(size)}>
      <rect x="7" y="2.5" width="10" height="19" rx="2.2" />
      <path d="M10 5.2h4" />
      <path d="M11 18.2h2" />
    </svg>
  )
}

