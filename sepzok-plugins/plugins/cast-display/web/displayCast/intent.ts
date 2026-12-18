export type DisplayCastPath = 'cloud' | 'lan'

export type DisplayCastIntent = {
  path?: DisplayCastPath
  code?: string
  seedAppId?: string
}

let pending: DisplayCastIntent = {}
let active: DisplayCastIntent | null = null

export function setDisplayCastIntent(next: DisplayCastIntent): void {
  pending = { ...next }
  active = null
}

/** Stable for the open display-cast view (survives Strict Mode remount). */
export function beginDisplayCast(): DisplayCastIntent {
  if (!active) {
    active = { ...pending }
    pending = {}
  }
  return { ...active }
}

export function finishDisplayCast(): void {
  active = null
  pending = {}
}

export function peekDisplayCastIntent(): DisplayCastIntent {
  return { ...(active || pending) }
}
