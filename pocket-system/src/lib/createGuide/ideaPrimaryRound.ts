import { loadEffortPreference } from '../agent/effortTier.ts'
import { isMinicpmOnDeviceModel } from '../llm/ondevice/catalog.ts'
import { withResolvedModel } from '../llm/resolveEffortModel.ts'
import { studioWriteTier } from '../llm/slotPrefs.ts'
import { loadSettings } from '../settings.ts'
import { directionLabel } from './ideaDirectionBoard.ts'
import { fuseIdeaDirections } from './ideaFusion.ts'
import { getDirectionNode, sampleDirectionNodes } from './directionTaxonomy/index.ts'
import {
  CREATE_IDEA_SYSTEM,
  CREATE_IDEA_SYSTEM_EN,
  createIdeaSystemForModel,
  defaultCompleteIdea,
  parseIdeaJson,
  type IdeaComplete,
} from './generateIdea.ts'

export const IDEA_PRIMARY_ROUND_TEMPERATURE = 0.85

export function resolveDirectionScopeLabels(
  scopeIds: readonly string[],
  locale: 'zh-CN' | 'en',
): { primary: string | null; manualSecondaries: string[] } {
  const ids = scopeIds.map((id) => id.trim()).filter(Boolean)
  const primaryNode = ids[0] ? getDirectionNode(ids[0]) : undefined
  const primary = primaryNode ? directionLabel(primaryNode, locale) : null
  const manualSecondaries: string[] = []
  const seen = new Set<string>()
  for (const id of ids.slice(1)) {
    const node = getDirectionNode(id)
    if (!node) continue
    const label = directionLabel(node, locale)
    const key = label.toLowerCase()
    if (!label || seen.has(key)) continue
    seen.add(key)
    manualSecondaries.push(label)
  }
  return { primary, manualSecondaries }
}

export function buildIdeaPrimaryRoundUserMessage(opts: {
  locale: 'zh-CN' | 'en'
  primaryLabel: string
  notes?: string
}): string {
  const primary = opts.primaryLabel.trim()
  const lines =
    opts.locale === 'en'
      ? [
          'Language: en',
          `Primary direction: ${primary}`,
          'Invent one concrete light-app idea grounded in this direction only.',
          'Output JSON: {"title":"…","goal":"…"}.',
        ]
      : [
          '语言：zh-CN',
          `主方向：${primary}`,
          '只围绕这个主方向写一条具体轻应用想法。',
          '输出 JSON：{"title":"…","goal":"…"}。',
        ]
  const notes = opts.notes?.trim()
  if (notes) {
    lines.push(
      opts.locale === 'en' ? `User note: ${notes}` : `用户说明：${notes}`,
    )
  }
  return lines.join('\n')
}

export async function generateIdeaPrimaryRound(opts: {
  locale: 'zh-CN' | 'en'
  primaryLabel: string
  manualSecondaries?: readonly string[]
  notes?: string
  signal?: AbortSignal
  complete?: IdeaComplete
  createSessionAppId?: string
  /** When false, skip random judge fusion (on-device MiniCPM). */
  allowRandomJudge?: boolean
  sampleSalt?: number
}): Promise<{ title: string; goal: string; manualFusionFailed?: boolean }> {
  const complete = opts.complete ?? defaultCompleteIdea
  const settings = loadSettings()
  const writeTier = studioWriteTier(loadEffortPreference())
  const write = withResolvedModel(settings, writeTier)
  const system = createIdeaSystemForModel(write.model, opts.locale)
  const user = buildIdeaPrimaryRoundUserMessage({
    locale: opts.locale,
    primaryLabel: opts.primaryLabel,
    notes: opts.notes,
  })
  const raw = await complete({
    messages: [
      { role: 'system', content: system },
      { role: 'user', content: user },
    ],
    signal: opts.signal,
    temperature: IDEA_PRIMARY_ROUND_TEMPERATURE,
    appId: opts.createSessionAppId,
  })
  let idea = parseIdeaJson(raw)
  const manual = (opts.manualSecondaries ?? [])
    .map((row) => row.trim())
    .filter(Boolean)
  if (manual.length) {
    const fused = await fuseIdeaDirections({
      locale: opts.locale,
      title: idea.title,
      goal: idea.goal,
      secondaries: manual,
      mode: 'required',
      signal: opts.signal,
      complete: async (call) => complete({ ...call, appId: opts.createSessionAppId }),
    })
    if (!fused.ok) {
      return { ...idea, manualFusionFailed: true }
    }
    idea = { title: fused.title, goal: fused.goal }
  }

  const allowJudge = opts.allowRandomJudge !== false
  if (allowJudge && !isMinicpmOnDeviceModel(write.model)) {
    const exclude = new Set(
      [opts.primaryLabel, ...manual]
        .map((row) => row.trim().toLowerCase())
        .filter(Boolean),
    )
    const randomNodes = sampleDirectionNodes({
      locale: opts.locale,
      count: 6,
      allowMedical: false,
      salt: opts.sampleSalt,
    })
    const randomLabels = randomNodes
      .map((node) => directionLabel(node, opts.locale))
      .filter((label) => label && !exclude.has(label.toLowerCase()))
    if (randomLabels.length) {
      const judged = await fuseIdeaDirections({
        locale: opts.locale,
        title: idea.title,
        goal: idea.goal,
        secondaries: randomLabels,
        mode: 'judge',
        signal: opts.signal,
        complete: async (call) => complete({ ...call, appId: opts.createSessionAppId }),
      })
      if (judged.ok) {
        idea = { title: judged.title, goal: judged.goal }
      }
    }
  }

  return idea
}

/** Stable exports for tests — primary-round system matches create idea without direction menu. */
export const IDEA_PRIMARY_SYSTEM_ZH = CREATE_IDEA_SYSTEM
export const IDEA_PRIMARY_SYSTEM_EN = CREATE_IDEA_SYSTEM_EN