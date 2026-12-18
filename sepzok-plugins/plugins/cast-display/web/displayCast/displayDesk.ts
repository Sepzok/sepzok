/**
 * Same desk rules as Android DisplayLanAuth.
 * The LAN response never includes the room owner token.
 * The cookie value is a session id.
 */

export const DISPLAY_DESK_COOKIE = 'sepzok_display_desk'
export const DISPLAY_DESK_FAIL_LIMIT = 5

export type DisplayDesk = {
  code: string
  session: string | null
  failures: number
}

/** Every field is always present. The Android asset build typechecks without strictNullChecks, so a boolean union would not narrow. */
export type DisplayDeskClaim = {
  ok: boolean
  status: number
  error: string
  message: string
  roomCode: string
  setCookie: string
}

export function createDisplayDesk(code: string): DisplayDesk {
  return { code, session: null, failures: 0 }
}

export function randomDeskCode(): string {
  const n = crypto.getRandomValues(new Uint32Array(1))[0]! % 100_000_000
  return String(n).padStart(8, '0')
}

export function randomDeskSession(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(18))
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_-'
  let out = ''
  for (const b of bytes) out += alphabet[b % alphabet.length]
  return out
}

export function cookieValue(cookieHeader: string, name: string): string {
  for (const part of cookieHeader.split(';')) {
    const eq = part.indexOf('=')
    if (eq < 0) continue
    if (part.slice(0, eq).trim() === name) return part.slice(eq + 1).trim()
  }
  return ''
}

export function deskSetCookie(session: string): string {
  return `${DISPLAY_DESK_COOKIE}=${session}; HttpOnly; SameSite=Lax; Path=/`
}

export function displayOwnerToken(opts: {
  ownerHeader: string
  cookieHeader: string
  deskSession: string | null
  roomOwnerToken: string
}): string {
  const header = opts.ownerHeader.trim()
  if (header && header === opts.roomOwnerToken) return opts.roomOwnerToken
  const session = (opts.deskSession || '').trim()
  const cookie = cookieValue(opts.cookieHeader, DISPLAY_DESK_COOKIE)
  if (session && cookie && cookie === session) return opts.roomOwnerToken
  return ''
}

function deskReject(status: number, error: string, message: string): DisplayDeskClaim {
  return { ok: false, status, error, message, roomCode: '', setCookie: '' }
}

export function claimDisplayDesk(
  desk: DisplayDesk,
  submitted: string,
  roomCode: string,
  session = randomDeskSession(),
): DisplayDeskClaim {
  if (desk.session) return deskReject(403, 'desk_used', '核对码已使用')
  if (desk.failures >= DISPLAY_DESK_FAIL_LIMIT) {
    return deskReject(403, 'desk_locked', '核对码已失效，请在手机上重新打开投屏')
  }
  const code = String(submitted || '').replace(/\s/g, '')
  if (code.length === 8 && /^[0-9]{8}$/.test(code) && code === desk.code) {
    desk.session = session
    return {
      ok: true,
      status: 200,
      error: '',
      message: '',
      roomCode,
      setCookie: deskSetCookie(session),
    }
  }
  desk.failures += 1
  if (desk.failures >= DISPLAY_DESK_FAIL_LIMIT) {
    return deskReject(403, 'desk_locked', '核对码已失效，请在手机上重新打开投屏')
  }
  return deskReject(403, 'desk_denied', '核对码不正确')
}
