import { AGENT_TOOLS } from '../tools/schemas.ts'
import type { AgentToolName } from '../tools/types.ts'
import {
  CLOUD_PROMPT_MAX_CHARS,
  COMMUNITY_PROJECT_TOOL_NAMES,
  COMMUNITY_WORKSPACES,
  PACK_COMPOSER_PLACEHOLDER_MAX_CHARS,
  PACK_EMPTY_NOTICE_MAX_CHARS,
  STUDIO_HARNESS_PACK_FORMAT,
  STUDIO_HARNESS_PACK_VERSION,
  type StudioHarnessChrome,
  type StudioHarnessDomain,
  type StudioHarnessLoop,
  type StudioHarnessPack,
  type StudioHarnessRequireTests,
  type StudioHarnessWorkspace,
} from './types.ts'

const COMMUNITY_PROJECT_TOOLS = new Set<AgentToolName>(
  COMMUNITY_PROJECT_TOOL_NAMES,
)

const HOST_TOOL_NAMES = new Set(
  AGENT_TOOLS.map((tool) => tool.function.name as AgentToolName),
)

const ID_RE = /^[a-z][a-z0-9._-]{1,63}$/

const DOMAINS = new Set<StudioHarnessDomain>([
  'coding',
  'app',
  'play',
  'p3d',
  'draw',
  'voxel',
  'skin',
  'scene',
  'custom',
])

const WORKSPACES = new Set<StudioHarnessWorkspace>([
  'project',
  'light-app',
  'play',
  'p3d',
  'draw',
  'voxel',
  'skin',
  'scene',
])

const REQUIRE_TESTS = new Set<StudioHarnessRequireTests>([
  'never',
  'if_present',
  'always',
  'after_usable',
])

export type StudioHarnessParseCode =
  | 'invalid'
  | 'entry'
  | 'tools'
  | 'workspace'
  | 'too_long'

export class StudioHarnessPackError extends Error {
  readonly code: StudioHarnessParseCode

  constructor(code: StudioHarnessParseCode) {
    super(code)
    this.name = 'StudioHarnessPackError'
    this.code = code
  }
}

function asRecord(input: unknown): Record<string, unknown> {
  if (typeof input === 'string') {
    try {
      const parsed: unknown = JSON.parse(input)
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>
      }
    } catch {
      throw new StudioHarnessPackError('invalid')
    }
    throw new StudioHarnessPackError('invalid')
  }
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw new StudioHarnessPackError('invalid')
  }
  return input as Record<string, unknown>
}

function parseLoop(raw: unknown): StudioHarnessLoop {
  if (raw == null) return {}
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new StudioHarnessPackError('invalid')
  }
  const o = raw as Record<string, unknown>
  const loop: StudioHarnessLoop = {}
  if (typeof o.maxTurns === 'number' && Number.isFinite(o.maxTurns)) {
    loop.maxTurns = Math.max(1, Math.min(64, Math.floor(o.maxTurns)))
  }
  if (
    typeof o.contextCharBudget === 'number' &&
    Number.isFinite(o.contextCharBudget)
  ) {
    loop.contextCharBudget = Math.max(
      400,
      Math.min(80_000, Math.floor(o.contextCharBudget)),
    )
  }
  if (typeof o.historyRecent === 'number' && Number.isFinite(o.historyRecent)) {
    loop.historyRecent = Math.max(0, Math.min(32, Math.floor(o.historyRecent)))
  }
  if (typeof o.enableThinking === 'boolean') {
    loop.enableThinking = o.enableThinking
  }
  if (typeof o.requirePreview === 'boolean') {
    loop.requirePreview = o.requirePreview
  }
  if (
    typeof o.requireTests === 'string' &&
    REQUIRE_TESTS.has(o.requireTests as StudioHarnessRequireTests)
  ) {
    loop.requireTests = o.requireTests as StudioHarnessRequireTests
  }
  if (typeof o.requireScreenshotCompare === 'boolean') {
    loop.requireScreenshotCompare = o.requireScreenshotCompare
  }
  if (typeof o.skipEndCheck === 'boolean') {
    loop.skipEndCheck = o.skipEndCheck
  }
  if (o.maxCheckPreview === null) loop.maxCheckPreview = null
  else if (
    typeof o.maxCheckPreview === 'number' &&
    Number.isFinite(o.maxCheckPreview)
  ) {
    loop.maxCheckPreview = Math.max(0, Math.floor(o.maxCheckPreview))
  }
  if (o.maxRunTests === null) loop.maxRunTests = null
  else if (typeof o.maxRunTests === 'number' && Number.isFinite(o.maxRunTests)) {
    loop.maxRunTests = Math.max(0, Math.floor(o.maxRunTests))
  }
  return loop
}

function parseTools(raw: unknown): AgentToolName[] {
  if (!Array.isArray(raw) || raw.length === 0) {
    throw new StudioHarnessPackError('tools')
  }
  const tools: AgentToolName[] = []
  for (const item of raw) {
    if (typeof item !== 'string' || !HOST_TOOL_NAMES.has(item as AgentToolName)) {
      throw new StudioHarnessPackError('tools')
    }
    const name = item as AgentToolName
    if (!tools.includes(name)) tools.push(name)
  }
  return tools
}

/** Community / imported packs. Official packs are built in code, not parsed. */
export function parseStudioHarnessPack(input: unknown): StudioHarnessPack {
  const raw = asRecord(input)
  if ('entry' in raw && raw.entry != null) {
    throw new StudioHarnessPackError('entry')
  }
  if (raw.format !== STUDIO_HARNESS_PACK_FORMAT) {
    throw new StudioHarnessPackError('invalid')
  }
  if (raw.version !== STUDIO_HARNESS_PACK_VERSION) {
    throw new StudioHarnessPackError('invalid')
  }
  if (raw.official === true) {
    throw new StudioHarnessPackError('invalid')
  }
  const id = typeof raw.id === 'string' ? raw.id.trim() : ''
  if (!ID_RE.test(id) || id.startsWith('official.')) {
    throw new StudioHarnessPackError('invalid')
  }
  const title = typeof raw.title === 'string' ? raw.title.trim() : ''
  if (!title || title.length > 40) {
    throw new StudioHarnessPackError('invalid')
  }
  const domain = raw.domain
  if (typeof domain !== 'string' || !DOMAINS.has(domain as StudioHarnessDomain)) {
    throw new StudioHarnessPackError('invalid')
  }
  const workspace = raw.workspace
  if (
    typeof workspace !== 'string' ||
    !WORKSPACES.has(workspace as StudioHarnessWorkspace)
  ) {
    throw new StudioHarnessPackError('invalid')
  }
  if (!COMMUNITY_WORKSPACES.has(workspace as StudioHarnessWorkspace)) {
    throw new StudioHarnessPackError('workspace')
  }
  const systemPrompt =
    typeof raw.systemPrompt === 'string' ? raw.systemPrompt : ''
  if (!systemPrompt.trim()) {
    throw new StudioHarnessPackError('invalid')
  }
  const promptMax = CLOUD_PROMPT_MAX_CHARS
  if (systemPrompt.length > promptMax) {
    throw new StudioHarnessPackError('too_long')
  }
  const tools = parseTools(raw.tools)
  if (workspace === 'project') {
    for (const name of tools) {
      if (!COMMUNITY_PROJECT_TOOLS.has(name)) {
        throw new StudioHarnessPackError('tools')
      }
    }
  }
  const emptyNotice = parseOptionalText(
    raw.emptyNotice,
    PACK_EMPTY_NOTICE_MAX_CHARS,
  )
  const composerPlaceholder = parseOptionalText(
    raw.composerPlaceholder,
    PACK_COMPOSER_PLACEHOLDER_MAX_CHARS,
  )
  const chrome = parseChrome(raw.chrome)
  return {
    format: STUDIO_HARNESS_PACK_FORMAT,
    version: STUDIO_HARNESS_PACK_VERSION,
    id,
    title,
    domain: domain as StudioHarnessDomain,
    workspace: workspace as StudioHarnessWorkspace,
    systemPrompt,
    tools,
    loop: parseLoop(raw.loop),
    ...(emptyNotice ? { emptyNotice } : {}),
    ...(composerPlaceholder ? { composerPlaceholder } : {}),
    ...(chrome ? { chrome } : {}),
  }
}

function parseOptionalText(raw: unknown, max: number): string | undefined {
  if (raw == null) return undefined
  if (typeof raw !== 'string') throw new StudioHarnessPackError('invalid')
  const text = raw.trim()
  if (!text) return undefined
  if (text.length > max) throw new StudioHarnessPackError('too_long')
  return text
}

function parseChrome(raw: unknown): StudioHarnessChrome | undefined {
  if (raw == null) return undefined
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new StudioHarnessPackError('invalid')
  }
  const o = raw as Record<string, unknown>
  if (o.createGuide == null) return undefined
  if (typeof o.createGuide !== 'boolean') {
    throw new StudioHarnessPackError('invalid')
  }
  return { createGuide: o.createGuide }
}
