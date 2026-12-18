/**
 * Light-app invoke waits here while the in-place「下载并启用」overlay runs.
 * Does not open Settings or the login-first capability sheet.
 */
export type PackEnableKind = 'slm' | 'speech' | 'engine' | 'image' | 'ocr' | 'decision'

export type PackEnableRequest = {
  packId: string
  kind: PackEnableKind
}

export type PackEnableResult = 'done' | 'cancelled'

type Opener = (req: PackEnableRequest) => void

let opener: Opener | null = null
let pending:
  | { req: PackEnableRequest; resolve: (result: PackEnableResult) => void }
  | null = null

export function bindPackEnableOpener(fn: Opener | null): void {
  opener = fn
}

export function peekPackEnableRequest(): PackEnableRequest | null {
  return pending?.req ?? null
}

export function resolvePackEnable(result: PackEnableResult): void {
  const wait = pending
  pending = null
  wait?.resolve(result)
}

export function waitForPackEnable(
  req: PackEnableRequest,
): Promise<PackEnableResult> {
  if (pending) {
    if (
      pending.req.packId === req.packId &&
      pending.req.kind === req.kind
    ) {
      const current = pending
      return new Promise((resolve) => {
        const prev = current.resolve
        current.resolve = (result) => {
          prev(result)
          resolve(result)
        }
      })
    }
    pending.resolve('cancelled')
    pending = null
  }
  if (!opener) return Promise.resolve('cancelled')
  return new Promise((resolve) => {
    pending = { req, resolve }
    opener?.(req)
  })
}

export function resetPackEnableForTests(): void {
  opener = null
  pending = null
}
