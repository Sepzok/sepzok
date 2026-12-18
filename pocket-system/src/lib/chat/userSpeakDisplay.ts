/**
 * Display-only rewrite for standard conversation bubbles.
 * Stored message.content stays as written.
 */

import { getLocale, t } from '../i18n/runtime.ts'
import type { Locale } from '../i18n/types.ts'
import { workspaceFileRoleLabel } from '../studio/workspaceFileRole.ts'

export const USER_SPEAK_LIVE_HIDE_RATIO = 0.45
export const USER_SPEAK_LIVE_HIDE_SPANS = 3

const PATH_IN_TEXT_RE =
  /`?(?:\.\.?\/)?(?:[\w.-]+\/)*[\w.-]+\.(?:html?|css|m?js|json|tsx?|md|svg|png|jpe?g|webp|gif)`?/gi

const TOOL_SPEAK_KEYS = [
  ['update_create_plan', 'studio.tool.action.updateCreatePlan'],
  ['list_platform_examples', 'studio.tool.action.listPlatformExamples'],
  ['read_platform_example', 'studio.tool.action.readPlatformExample'],
  ['summarize_installed_app', 'studio.tool.action.summarizeInstalledApp'],
  ['list_installed_apps', 'studio.tool.action.listInstalledApps'],
  ['list_capabilities', 'studio.tool.action.listCapabilities'],
  ['call_capability', 'studio.tool.action.callCapability'],
  ['read_provider_docs', 'studio.tool.action.readProviderDocs'],
  ['register_http_routes', 'studio.tool.action.registerHttpRoutes'],
  ['request_http_gateway', 'studio.tool.action.requestHttpGateway'],
  ['update_task_brief', 'studio.tool.action.updateCreatePlan'],
  ['interact_preview', 'studio.tool.action.interactPreview'],
  ['check_preview', 'studio.tool.action.checkPreview'],
  ['search_icons', 'studio.tool.action.searchIcons'],
  ['list_icons', 'studio.tool.action.listIcons'],
  ['suggest_idea', 'studio.tool.action.suggestIdea'],
  ['update_idea', 'studio.tool.action.updateIdea'],
  ['adopt_idea', 'studio.tool.action.adoptIdea'],
  ['delete_file', 'studio.tool.action.deleteFile'],
  ['write_file', 'studio.tool.action.writeFile'],
  ['list_files', 'studio.tool.action.listFiles'],
  ['read_file', 'studio.tool.action.readFile'],
  ['grep_file', 'studio.tool.action.grepFile'],
  ['edit_file', 'studio.tool.action.editFile'],
  ['run_tests', 'studio.tool.action.runTests'],
  ['set_meta', 'studio.tool.action.setMeta'],
  ['set_icon', 'studio.tool.action.setIcon'],
  ['ask_user', 'studio.tool.action.askUser'],
] as const

const FILE_LEFT_RE =
  /(?:\.\.?\/)?(?:[\w.-]+\/)*[\w.-]+\.[A-Za-z][A-Za-z0-9]{0,4}\b/g
const SNAKE_TOOL_RE = /\b[a-z][a-z0-9]*(?:_[a-z0-9]+)+\b/g
const KEBAB_RE = /\b[a-z][a-z0-9]*(?:-[a-z0-9]+){2,}\b/g
const HASH_SEL_RE = /#[A-Za-z_][\w-]*/g
const TICK_RE = /`[^`]+`/g

function collapseSpeakSpaces(text: string): string {
  return text.replace(/[^\S\n]+/g, ' ').replace(/ ?\n ?/g, '\n').trim()
}

function replacePathTokens(
  text: string,
  tr: (key: string) => string,
): string {
  return text.replace(
    new RegExp(PATH_IN_TEXT_RE.source, PATH_IN_TEXT_RE.flags),
    (raw) => {
      const path = raw.replace(/`/g, '')
      return workspaceFileRoleLabel(path, tr) || raw
    },
  )
}

function replaceToolTokens(
  text: string,
  tr: (key: string) => string,
): string {
  let next = text
  for (const [name, key] of TOOL_SPEAK_KEYS) {
    next = next.replace(new RegExp(`\\b${name}\\b`, 'g'), () => tr(key))
  }
  return next
}

function replaceStandaloneTech(
  text: string,
  tr: (key: string) => string,
): string {
  const page = tr('studio.fileRole.page')
  const styles = tr('studio.fileRole.styles')
  const script = tr('studio.fileRole.script')
  const previewLook = tr('studio.tool.action.interactPreview')
  return text
    .replace(/\bJavaScript\b/gi, script)
    .replace(/(?<![A-Za-z0-9.])html(?![A-Za-z0-9])/gi, page)
    .replace(/(?<![A-Za-z0-9.])css(?![A-Za-z0-9])/gi, styles)
    .replace(/(?<![A-Za-z0-9.])js(?![A-Za-z0-9])/gi, script)
    .replace(/探页/g, previewLook)
}

/** Assistant asides in the other UI language — hide, do not translate. */
export function isOffLocaleUserSpeak(
  text: string,
  locale: Locale = getLocale(),
): boolean {
  const line = String(text || '').trim()
  if (!line) return false
  const latin = (line.match(/[A-Za-z]/g) || []).length
  const cjk = (line.match(/[\u4e00-\u9fff]/g) || []).length
  if (locale === 'en') return cjk >= 4 && latin === 0
  return latin >= 8 && cjk === 0
}

export function leftoverUserSpeakSpans(text: string): string[] {
  const spans: { start: number; end: number; text: string }[] = []
  const add = (re: RegExp) => {
    const copy = new RegExp(re.source, re.flags.includes('g') ? re.flags : `${re.flags}g`)
    for (const match of text.matchAll(copy)) {
      if (match.index == null || !match[0]) continue
      spans.push({
        start: match.index,
        end: match.index + match[0].length,
        text: match[0],
      })
    }
  }
  add(TICK_RE)
  add(FILE_LEFT_RE)
  add(SNAKE_TOOL_RE)
  add(KEBAB_RE)
  add(HASH_SEL_RE)
  spans.sort((a, b) => a.start - b.start || b.end - a.end)
  const kept: string[] = []
  let cursor = 0
  for (const span of spans) {
    if (span.start < cursor) continue
    kept.push(span.text)
    cursor = span.end
  }
  return kept
}

export function shouldHideUserSpeakFromLive(spoken: string): boolean {
  const line = spoken.trim()
  if (!line) return false
  if (isOffLocaleUserSpeak(line)) return true
  const leftover = leftoverUserSpeakSpans(line)
  if (leftover.length >= USER_SPEAK_LIVE_HIDE_SPANS) return true
  const leftoverChars = leftover.reduce((count, span) => count + span.length, 0)
  return leftoverChars / line.length >= USER_SPEAK_LIVE_HIDE_RATIO
}

export function speakForDialog(
  text: string,
  tr: (key: string) => string = t,
): string {
  const raw = String(text || '')
  if (!raw.trim()) return raw
  const spoken = collapseSpeakSpaces(
    replaceStandaloneTech(replaceToolTokens(replacePathTokens(raw, tr), tr), tr),
  )
  return spoken || raw.trim()
}

export function speakForLive(
  text: string,
  tr: (key: string) => string = t,
): string {
  if (isOffLocaleUserSpeak(text)) return ''
  const spoken = speakForDialog(text, tr)
  if (!spoken) return ''
  return shouldHideUserSpeakFromLive(spoken) ? '' : spoken
}

/**
 * Dialog display: non-tech rewrite, then original in parentheses when changed.
 * Live / TTS keep {@link speakForDialog} without the paren trailer.
 */
export function speakDialogDisplay(
  text: string,
  tr: (key: string) => string = t,
): string {
  const raw = String(text || '')
  const trimmed = raw.trim()
  if (!trimmed) return raw
  const spoken = speakForDialog(raw, tr)
  if (spoken === trimmed) return spoken
  return `${spoken} (${trimmed})`
}

/** User bubbles stay as typed. Assistant-side display uses dialog speak + original. */
export function speakAssistantDisplay(
  role: string | undefined,
  text: string,
  tr: (key: string) => string = t,
): string {
  if (role === 'user') return text
  return speakDialogDisplay(text, tr)
}
