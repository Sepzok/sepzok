import { effectiveAiTransport } from '../../cloud/preferOfficialCloud.ts'
import type { RuntimeFieldContext } from '../runtimeFieldContext.ts'

export function readAiTransport(
  ctx: RuntimeFieldContext,
): 'byok' | 'pocket_proxy' | 'ondevice' | 'off' {
  return effectiveAiTransport(ctx.settings)
}

export function readHasLocalLlmKey(ctx: RuntimeFieldContext): boolean {
  return Boolean(ctx.settings.apiKey?.trim())
}
