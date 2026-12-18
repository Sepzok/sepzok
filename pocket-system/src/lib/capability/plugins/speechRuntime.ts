import type { RuntimeFieldContext } from '../runtimeFieldContext.ts'

export function readSpeechAsrPluginId(ctx: RuntimeFieldContext): string {
  return ctx.speech.speechAsrPluginId
}

export function readSpeechTtsPluginId(ctx: RuntimeFieldContext): string {
  return ctx.speech.speechTtsPluginId
}

export function readInstalledSpeechPackIds(ctx: RuntimeFieldContext): string[] {
  return ctx.speech.installedPackIds
}
