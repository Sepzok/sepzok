import { requestHostConfirm } from '../hostDialog.ts'
import { t } from '../i18n/runtime.ts'

export class PrivateAccessDeclined extends Error {
  constructor() { super('Private access declined') }
}

export type PrivateAccessContext = {
  frame: HTMLIFrameElement
  title: string
  current: () => boolean
}

type Grant = { appId: string; preview: boolean; allowed: boolean }
const grants = new WeakMap<HTMLIFrameElement, Grant>()

/** Host-owned consent. Never accept a principal or grant from the document. */
export async function authorizePrivateAccess(
  ctx: PrivateAccessContext | undefined, appId: string | undefined,
  preview: boolean, method: string,
) {
  if (!ctx || !appId?.trim() || !ctx.current()) throw new Error('Private access unavailable')
  const { frame } = ctx
  let grant = grants.get(frame)
  if (method === 'readPrivate') {
    if (grant && !grant.allowed) throw new Error('Private access pending')
    const next = { appId, preview, allowed: false }
    grants.set(frame, next)
    const revoke = () => {
      if (grants.get(frame) === next) grants.delete(frame)
    }
    frame.addEventListener('load', revoke, { once: true })
    try {
      const ok = await requestHostConfirm({
        title: t('errors.privateData.title'),
        body: t('errors.privateData.body', { name: ctx.title }),
        confirmLabel: t('errors.privateData.allow'),
        cancelLabel: t('chrome.common.cancel'),
      })
      if (!ok || !ctx.current() || grants.get(frame) !== next) {
        throw new PrivateAccessDeclined()
      }
      next.allowed = true
      grant = next
    } finally {
      if (!next.allowed) {
        frame.removeEventListener('load', revoke)
        revoke()
      }
    }
  }
  if (!grant?.allowed || grant.appId !== appId || grant.preview !== preview) {
    throw new Error('Private access requires consent')
  }
  return {
    current: () => ctx.current() && grants.get(frame) === grant,
    revoke: () => { if (grants.get(frame) === grant) grants.delete(frame) },
  }
}
