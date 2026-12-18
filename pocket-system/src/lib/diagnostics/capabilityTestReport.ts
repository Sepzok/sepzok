/**
 * Record settings / demo capability test failures into the issue journal
 * so users can upload feedback and production triage can prioritize (speech P0).
 */

import {
  reportProcessError,
  type ReportProcessErrorContext,
} from './reportProcessError.ts'
import type { IssueRecord } from './issueJournal.ts'
import {
  readSpeechDiagnosticSnapshot,
  type SpeechDiagnosticSnapshot,
} from './speechDiagnosticSnapshot.ts'
import { speechEngineNativeErrorMark } from '../speech/engineNotReady.ts'
import { OnDeviceSpeechError } from '../speech/speechBridge.generated.ts'

export type CapabilityTestArea = 'speech-tts' | 'speech-asr' | 'llm'

export type CapabilityTestSource = 'settings' | 'demo' | 'preview'

export type CapabilityTestRoute = 'gateway' | 'ondevice' | 'cloud' | 'direct'

export type CapabilityTestContext = {
  area: CapabilityTestArea
  source?: CapabilityTestSource
  route?: CapabilityTestRoute
  providerId?: string
  modelId?: string
  connectionId?: string
  routeName?: string
  appId?: string
  appName?: string
  /** User-facing copy when it differs from the technical message. */
  uiMessage?: string
  errorCode?: string
  speech?: SpeechDiagnosticSnapshot
}

function technicalText(err: unknown): string {
  if (err instanceof Error) return err.message || err.name || 'Error'
  return String(err ?? '')
}

function areaRootTag(area: CapabilityTestArea): 'speech' | 'llm' {
  return area.startsWith('speech') ? 'speech' : 'llm'
}

function areaKindTag(area: CapabilityTestArea): string {
  if (area === 'speech-tts') return 'tts'
  if (area === 'speech-asr') return 'asr'
  return 'chat'
}

/** Build journal tags for online-feedback priority (speech/ondevice → P0). */
export function buildCapabilityTestTags(
  ctx: CapabilityTestContext,
  message: string,
): string[] {
  const tags = [
    'capability-test',
    areaRootTag(ctx.area),
    areaKindTag(ctx.area),
    ctx.source || 'settings',
  ]
  if (ctx.route) tags.push(ctx.route)
  if (ctx.route === 'ondevice' || new RegExp(`${speechEngineNativeErrorMark()}|尚未链接|ondevice|本机`).test(message)) {
    tags.push('ondevice')
  }
  if (ctx.connectionId) tags.push(ctx.connectionId)
  if (ctx.routeName) tags.push(ctx.routeName)
  if (ctx.errorCode) tags.push(ctx.errorCode)
  return tags.slice(0, 12)
}

/** Normalize gateway / native speech errors for journal (keep machine codes). */
export function speechErrorJournalMessage(err: unknown): {
  message: string
  code?: string
} {
  if (err instanceof OnDeviceSpeechError) {
    return { message: `[${err.code}] ${err.message}`, code: err.code }
  }
  const raw = technicalText(err).trim()
  const bracket = raw.match(/^\[([a-z0-9_]+)\]\s*(.*)$/i)
  if (bracket) {
    return {
      message: raw,
      code: bracket[1],
    }
  }
  return { message: raw }
}

export function formatCapabilityTestDetail(ctx: CapabilityTestContext): string {
  const speech =
    ctx.speech ??
    (ctx.area.startsWith('speech') ? readSpeechDiagnosticSnapshot() : undefined)
  return JSON.stringify({
    test: ctx.source || 'settings',
    area: ctx.area,
    route: ctx.route,
    providerId: ctx.providerId,
    modelId: ctx.modelId,
    connectionId: ctx.connectionId,
    routeName: ctx.routeName,
    uiMessage: ctx.uiMessage,
    errorCode: ctx.errorCode,
    speech,
  })
}

function reportCapabilityTest(
  err: unknown,
  ctx: CapabilityTestContext,
  kind: ReportProcessErrorContext['kind'],
): IssueRecord | null {
  const parsed = speechErrorJournalMessage(err)
  if (!parsed.message) return null
  const enriched: CapabilityTestContext = {
    ...ctx,
    errorCode: ctx.errorCode ?? parsed.code,
  }
  const journalErr = new Error(parsed.message)
  if (err instanceof Error && err.stack) journalErr.stack = err.stack
  return reportProcessError(journalErr, {
    kind,
    appId: ctx.appId,
    appName: ctx.appName,
    tags: buildCapabilityTestTags(enriched, parsed.message),
    formatted: formatCapabilityTestDetail(enriched),
  })
}

/** Settings → 语音 / AI「试一下」failures. */
export function reportCapabilityTestFailure(
  err: unknown,
  ctx: CapabilityTestContext,
): IssueRecord | null {
  return reportCapabilityTest(err, ctx, 'host')
}

/** Light-app sepzok.capability invoke failures (speech / LLM demo apps). */
export function reportCapabilityInvokeFailure(
  err: unknown,
  ctx: {
    appId?: string
    appName?: string
    connectionId: string
    routeName: string
    source?: CapabilityTestSource
  },
): IssueRecord | null {
  const area = inferInvokeArea(ctx.connectionId, ctx.routeName)
  if (!area) {
    return reportProcessError(err, {
      kind: 'gateway',
      appId: ctx.appId,
      appName: ctx.appName,
      tags: ['bridge', 'capability', ctx.connectionId, ctx.routeName].slice(0, 12),
      formatted: JSON.stringify({
        connectionId: ctx.connectionId,
        routeName: ctx.routeName,
        source: ctx.source || 'demo',
      }),
    })
  }
  return reportCapabilityTest(
    err,
    {
      area,
      source: ctx.source || 'demo',
      route: 'gateway',
      connectionId: ctx.connectionId,
      routeName: ctx.routeName,
      appId: ctx.appId,
      appName: ctx.appName,
    },
    'gateway',
  )
}

function inferInvokeArea(
  connectionId: string,
  routeName: string,
): CapabilityTestArea | null {
  if (
    connectionId !== 'sepzok-speech' &&
    connectionId !== 'sepzok-llm' &&
    connectionId !== 'sepzok-reply'
  ) {
    return null
  }
  if (connectionId === 'sepzok-llm' || connectionId === 'sepzok-reply') return 'llm'
  if (/synthesis|tts/i.test(routeName)) return 'speech-tts'
  if (/recognize|asr/i.test(routeName)) return 'speech-asr'
  return 'speech-asr'
}
