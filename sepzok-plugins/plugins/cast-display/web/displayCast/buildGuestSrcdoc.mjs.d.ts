export function buildGuestSrcdoc(
  pkg: {
    app?: { files?: Record<string, string>; entry?: string }
    displayStorage?: Record<string, string>
  },
  cloudApiBase: string | null,
  opts?: { speech?: boolean },
): string

export function getBuildGuestSrcdocJs(): string
export const BUILD_GUEST_SRCDOC_JS: string
