import { buildRuntimeDocument } from '../runtime.ts'
import type { AppFileMap } from '../../types.ts'

export type ImeClaimContext = {
  appId: string
  files: AppFileMap
  entry?: string
}

/** Same light-app document the system IME WebView hosts after claim. */
export function buildImeKeyboardDocument(ctx: ImeClaimContext): string {
  const entry = ctx.entry || 'index.html'
  const doc = buildRuntimeDocument(ctx.files, entry, {
    imeBridge: true,
    imePinyinBridge: true,
    capabilityBridge: true,
    clipboardBridge: true,
    connectionsBridge: false,
    deviceBridge: false,
  })
  return doc.srcdoc
}
