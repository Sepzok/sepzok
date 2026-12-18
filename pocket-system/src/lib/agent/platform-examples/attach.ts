/**
 * Attach kernel + already-selected platform example bodies to Agent prompts.
 * Kernel goes on the system suffix (stable prefix unchanged). Selected ids
 * go on the user turn. Bodies come from the constraint pack, then catalog.
 */
import { rewriteOfficialConnectionId } from '../../capability/officialConnectionIds.ts'
import { isLightAppConnectionId } from '../../capability/lightAppInvoke.ts'
import {
  IDEA_CAPABILITIES,
  ideaCapabilityExampleId,
  ideaCapabilityIdsFromDraft,
  type IdeaCapabilityId,
} from '../../createGuide/ideaCapabilities.ts'
import type { Locale } from '../../i18n/types.ts'
import type { CapabilityRequest, ChatMessage } from '../../../types.ts'
import { isEnglishAgentLocale } from '../agentLocale.ts'
import {
  findExample,
  getActiveConstraintPack,
  getBuiltinConstraintPack,
} from '../constraints/index.ts'
import {
  overlayExampleLocale,
  platformExamplePackSource,
} from '../localeOverlay.ts'
import type { WorkspaceMeta } from '../tools/types.ts'
import {
  formatPlatformExample,
  type PlatformExampleListOptions,
} from './catalog.ts'
import { webSearchCapabilityOn } from '../../webSearch/shipped.ts'

export const KERNEL_PLATFORM_EXAMPLE_IDS = [
  'local-storage-prefix',
  'mobile-safe-layout',
] as const

export const ATTACHED_PLATFORM_EXAMPLES_MARKER = '【已附平台示例】'
export const ATTACHED_PLATFORM_EXAMPLES_MARKER_EN = '[Attached platform examples]'

/** One primary example per create-picker chip. `mic_record` has no snippet. */
export const IDEA_CAPABILITY_EXAMPLE_IDS: Record<
  IdeaCapabilityId,
  string | null
> = {
  speech_recognize: 'speech-asr',
  speech_recognize_online: 'speech-asr',
  speech_synthesis: 'speech-tts-cache',
  speech_synthesis_online: 'speech-tts-cache',
  slm: 'reply-chat-stream',
  llm: 'ai-chat-stream',
  translate: 'translate-oneshot',
  translate_online: 'translate-oneshot',
  ocr: 'ocr-recognize',
  detect: 'detect-still',
  decision: 'decision-system-one',
  media: 'media-pick',
  camera: 'camera-preview',
  mic_record: null,
  activity: 'activity-steps',
  motion: 'motion-tilt',
  shake: 'motion-shake',
  haptic: 'device-wake-haptic',
  remind: 'remind-schedule',
  share: 'share-send',
  web_search: webSearchCapabilityOn() ? 'web-search' : null,
  provide_actions: 'light-app-action-provide',
}

const KEYBOARD_EXAMPLE_IDS = [
  'speech-ime',
  'ime-pad-fit',
  'ime-pad-chrome',
  'ime-pad-keys',
] as const

const LAYOUT_ONLY_EXAMPLE_IDS = new Set([
  'preferred-orientation',
  'overlay-modal-center',
  'canvas-2d-game',
])

function hasCap(caps: readonly string[] | undefined, ...needles: string[]): boolean {
  if (!caps?.length) return false
  const set = new Set(caps.map((c) => c.trim()))
  return needles.some((n) => set.has(n))
}

export function exampleIdsForIdeaCapabilities(
  ids: readonly string[] | null | undefined,
): string[] {
  const out: string[] = []
  const seen = new Set<string>()
  for (const id of ideaCapabilityIdsFromDraft({ capabilityIds: ids })) {
    const exampleId = Object.prototype.hasOwnProperty.call(
      IDEA_CAPABILITY_EXAMPLE_IDS,
      id,
    )
      ? IDEA_CAPABILITY_EXAMPLE_IDS[id]
      : ideaCapabilityExampleId(id)
    if (!exampleId || seen.has(exampleId)) continue
    seen.add(exampleId)
    out.push(exampleId)
  }
  return out
}

export function exampleIdsForRequestedCapabilities(
  requests: readonly CapabilityRequest[] | null | undefined,
): string[] {
  const out: string[] = []
  const seen = new Set<string>()
  const add = (id: string | null | undefined) => {
    if (!id || seen.has(id)) return
    seen.add(id)
    out.push(id)
  }
  for (const row of requests ?? []) {
    const connectionId = rewriteOfficialConnectionId(row.connectionId)
    const caps = row.capabilities
    const emptyCaps = !caps?.length
    if (connectionId === 'sepzok-speech') {
      if (emptyCaps || hasCap(caps, 'speech_recognize')) add('speech-asr')
      if (emptyCaps || hasCap(caps, 'speech_synthesis')) add('speech-tts-cache')
      continue
    }
    if (connectionId === 'sepzok-llm') add('ai-chat-stream')
    if (connectionId === 'sepzok-reply') add('reply-chat-stream')
    if (connectionId === 'sepzok-translate') add('translate-oneshot')
    if (connectionId === 'sepzok-ocr') add('ocr-recognize')
    if (connectionId === 'sepzok-video') add('video-edit')
    if (connectionId === 'sepzok-detect') add('detect-still')
    if (connectionId === 'sepzok-decision') add('decision-system-one')
    if (connectionId === 'sepzok-camera') add('camera-preview')
    if (connectionId === 'sepzok-media') add('media-pick')
    if (connectionId === 'sepzok-image') add('ondevice-image-generate')
    if (connectionId === 'sepzok-activity') add('activity-steps')
    if (connectionId === 'sepzok-motion') add('motion-tilt')
    if (connectionId === 'sepzok-shake') add('motion-shake')
    if (connectionId === 'sepzok-gamepad') add('gamepad-input')
    if (connectionId === 'sepzok-web' && webSearchCapabilityOn()) add('web-search')
    if (isLightAppConnectionId(connectionId)) add('light-app-action-invoke')
  }
  return out
}

export type SituationExampleInput = {
  acceptKeyboard?: boolean
  preferredOrientation?: string | null
  form?: string | null
  projection?: string | null
  orientation?: string | null
}

export function exampleIdsForSituation(opts: SituationExampleInput): string[] {
  const out: string[] = []
  const seen = new Set<string>()
  const add = (id: string) => {
    if (seen.has(id)) return
    seen.add(id)
    out.push(id)
  }
  if (opts.acceptKeyboard) {
    for (const id of KEYBOARD_EXAMPLE_IDS) add(id)
  }
  const form = opts.form?.trim() || ''
  const orientation = opts.orientation?.trim() || ''
  const preferred = opts.preferredOrientation?.trim() || ''
  const isGame = form === 'game'
  const isLandscape = preferred === 'landscape' || orientation === 'landscape'
  const isPortrait = preferred === 'portrait' || orientation === 'portrait'
  if (isGame || isLandscape) {
    add('overlay-modal-center')
    if (isLandscape && !isPortrait) add('preferred-orientation')
    const projection = opts.projection?.trim() || (isGame ? '2d' : '')
    if (projection === '2d') add('canvas-2d-game')
  }
  return out
}

export function collectUserPlatformExampleIds(meta: WorkspaceMeta): string[] {
  const hint = meta.createIdeaHint
  const out: string[] = []
  const seen = new Set<string>(KERNEL_PLATFORM_EXAMPLE_IDS)
  const add = (ids: readonly string[]) => {
    for (const id of ids) {
      if (!id || seen.has(id)) continue
      seen.add(id)
      out.push(id)
    }
  }
  add(exampleIdsForIdeaCapabilities(hint?.capabilityIds))
  if ((hint?.invokeActionKeys ?? []).some((key) => key.trim())) {
    add(['light-app-action-invoke'])
  }
  if (
    (meta.createPlan?.invokeActions ?? []).some((row) =>
      isLightAppConnectionId((row.connectionId || '').trim()),
    )
  ) {
    add(['light-app-action-invoke'])
  }
  add(exampleIdsForRequestedCapabilities(meta.requestedCapabilities))
  add(
    exampleIdsForSituation({
      acceptKeyboard: meta.acceptKeyboard === true,
      preferredOrientation: meta.preferredOrientation,
      form: hint?.form,
      projection: hint?.projection,
      orientation: hint?.orientation,
    }),
  )
  return out
}

export function historyHasAttachedPlatformExamples(
  history: readonly ChatMessage[] | null | undefined,
): boolean {
  for (const row of history ?? []) {
    const text = row.content || ''
    if (
      text.includes(ATTACHED_PLATFORM_EXAMPLES_MARKER) ||
      text.includes(ATTACHED_PLATFORM_EXAMPLES_MARKER_EN)
    ) {
      return true
    }
  }
  return false
}

async function formatOneAttachedExample(
  id: string,
  locale: Locale,
  opts?: PlatformExampleListOptions,
): Promise<string | null> {
  try {
    const pack = await getActiveConstraintPack()
    const fromPack = findExample(pack, id)
    if (fromPack) {
      if (fromPack.heavy && opts?.allowHeavy !== true) return null
      const builtinEx = findExample(getBuiltinConstraintPack(), id)
      const localized = overlayExampleLocale(fromPack, locale, {
        builtinBody: builtinEx?.body,
      })
      return [
        `// id=${localized.id} · ${localized.title}`,
        `// ${localized.description}`,
        platformExamplePackSource(pack.packVersion, locale),
        '',
        localized.body,
      ].join('\n')
    }
  } catch {
    // fall through to builtin catalog
  }
  try {
    return formatPlatformExample(id, opts, locale)
  } catch {
    return null
  }
}

export async function formatAttachedPlatformExamples(
  ids: readonly string[],
  locale: Locale = 'zh-CN',
  opts?: PlatformExampleListOptions,
): Promise<string> {
  const blocks: string[] = []
  for (const id of ids) {
    const body = await formatOneAttachedExample(id, locale, opts)
    if (!body) continue
    blocks.push(`### ${id}\n${body}`)
  }
  return blocks.join('\n\n')
}

function kernelIntro(locale: Locale): string {
  return isEnglishAgentLocale(locale)
    ? `## Attached platform examples (kernel)
Bodies for local-storage-prefix and mobile-safe-layout follow. Do not call read_platform_example for these ids.`
    : `## 已附平台示例（内核）
local-storage-prefix 与 mobile-safe-layout 正文如下。这两个 id 不要再 read_platform_example。`
}

function userIntro(locale: Locale, ids: readonly string[]): string {
  const marker = isEnglishAgentLocale(locale)
    ? ATTACHED_PLATFORM_EXAMPLES_MARKER_EN
    : ATTACHED_PLATFORM_EXAMPLES_MARKER
  const hasCapabilityExample = ids.some((id) => !LAYOUT_ONLY_EXAMPLE_IDS.has(id))
  const body = isEnglishAgentLocale(locale)
    ? hasCapabilityExample
      ? 'Code samples for already-selected capabilities follow. Do not call read_platform_example for these ids. After wiring, set_meta(requestedCapabilities).'
      : 'Layout / canvas samples follow. Do not call read_platform_example for these ids.'
    : hasCapabilityExample
      ? '下面是已选能力的代码参考正文。这些 id 不要再 read_platform_example。接线后 set_meta(requestedCapabilities)。'
      : '下面是版面 / Canvas 的代码参考正文。这些 id 不要再 read_platform_example。'
  return `${marker}\n${body}`
}

export async function attachPlatformExamplePrompts(opts: {
  systemPrompt: string
  userPrompt: string
  meta: WorkspaceMeta
  locale?: Locale
  history?: readonly ChatMessage[] | null
  allowHeavy?: boolean
}): Promise<{ systemPrompt: string; userPrompt: string }> {
  const locale = opts.locale ?? 'zh-CN'
  const packOpts: PlatformExampleListOptions = {
    allowHeavy: opts.allowHeavy === true,
  }
  const kernelBody = await formatAttachedPlatformExamples(
    KERNEL_PLATFORM_EXAMPLE_IDS,
    locale,
    packOpts,
  )
  const systemPrompt = kernelBody
    ? `${opts.systemPrompt.trimEnd()}\n\n${kernelIntro(locale)}\n\n${kernelBody}`
    : opts.systemPrompt

  if (historyHasAttachedPlatformExamples(opts.history)) {
    return { systemPrompt, userPrompt: opts.userPrompt }
  }
  const userIds = collectUserPlatformExampleIds(opts.meta)
  if (!userIds.length) {
    return { systemPrompt, userPrompt: opts.userPrompt }
  }
  const userBody = await formatAttachedPlatformExamples(userIds, locale, packOpts)
  if (!userBody) {
    return { systemPrompt, userPrompt: opts.userPrompt }
  }
  return {
    systemPrompt,
    userPrompt: `${opts.userPrompt.trimEnd()}\n\n${userIntro(locale, userIds)}\n\n${userBody}`,
  }
}

/** Guard: every picker chip has an explicit map row (null = do not invent). */
export function ideaCapabilityExampleMapComplete(): boolean {
  return IDEA_CAPABILITIES.every((row) =>
    Object.prototype.hasOwnProperty.call(IDEA_CAPABILITY_EXAMPLE_IDS, row.id),
  )
}
