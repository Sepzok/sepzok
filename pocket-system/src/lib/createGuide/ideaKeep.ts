import { hostStorageGet, hostStorageSet } from '../hostStorage.ts'

export const IDEA_KEEP_STORAGE_KEY = 'sepzok.create.ideaKeep.v1'
export const IDEA_KEEP_CAP = 40

export type KeptIdeaKit = {
  capabilityIds: string[]
  invokeActionKeys: string[]
  sparkFormBias?: string
  sparkIdeaStyle?: string
}

export type KeptIdea = {
  id: string
  title: string
  body: string
  mix: string
  kit: KeptIdeaKit
  savedAt: number
}

function asStringList(raw: unknown): string[] {
  if (!Array.isArray(raw)) return []
  const out: string[] = []
  const seen = new Set<string>()
  for (const row of raw) {
    const bit = String(row ?? '').trim()
    if (!bit || seen.has(bit)) continue
    seen.add(bit)
    out.push(bit)
  }
  return out
}

function parseKeptIdea(raw: unknown): KeptIdea | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const row = raw as Record<string, unknown>
  const id = String(row.id ?? '').trim()
  const title = String(row.title ?? '').trim()
  const body = String(row.body ?? '').trim()
  if (!id || !title) return null
  const kitRaw =
    row.kit && typeof row.kit === 'object' && !Array.isArray(row.kit)
      ? (row.kit as Record<string, unknown>)
      : {}
  const savedAt = Number(row.savedAt)
  return {
    id,
    title,
    body,
    mix: String(row.mix ?? '').trim(),
    kit: {
      capabilityIds: asStringList(kitRaw.capabilityIds),
      invokeActionKeys: asStringList(kitRaw.invokeActionKeys),
      sparkFormBias: String(kitRaw.sparkFormBias ?? '').trim() || undefined,
      sparkIdeaStyle: String(kitRaw.sparkIdeaStyle ?? '').trim() || undefined,
    },
    savedAt: Number.isFinite(savedAt) ? savedAt : 0,
  }
}

export function parseKeptIdeas(raw: string | null | undefined): KeptIdea[] {
  if (!raw?.trim()) return []
  try {
    const parsed = JSON.parse(raw) as unknown
    const list = Array.isArray(parsed)
      ? parsed
      : parsed && typeof parsed === 'object' && Array.isArray((parsed as { items?: unknown }).items)
        ? (parsed as { items: unknown[] }).items
        : []
    const out: KeptIdea[] = []
    const seen = new Set<string>()
    for (const row of list) {
      const item = parseKeptIdea(row)
      if (!item) continue
      const key = item.title.toLowerCase()
      if (seen.has(key) || seen.has(item.id)) continue
      seen.add(key)
      seen.add(item.id)
      out.push(item)
      if (out.length >= IDEA_KEEP_CAP) break
    }
    return out
  } catch {
    return []
  }
}

export function loadKeptIdeas(): KeptIdea[] {
  return parseKeptIdeas(hostStorageGet(IDEA_KEEP_STORAGE_KEY))
}

export function writeKeptIdeas(items: readonly KeptIdea[]): KeptIdea[] {
  const next = parseKeptIdeas(JSON.stringify({ items }))
  hostStorageSet(IDEA_KEEP_STORAGE_KEY, JSON.stringify({ items: next }))
  return next
}

export function keepIdeaSpot(
  items: readonly KeptIdea[],
  spot: {
    id?: string
    title: string
    body: string
    mix: string
    kit: KeptIdeaKit
  },
  now = Date.now(),
): KeptIdea[] {
  const title = spot.title.trim()
  const body = spot.body.trim()
  if (!title) return [...items]
  const id = spot.id?.trim() || `keep-${now}`
  const entry: KeptIdea = {
    id,
    title,
    body,
    mix: spot.mix.trim(),
    kit: {
      capabilityIds: asStringList(spot.kit.capabilityIds),
      invokeActionKeys: asStringList(spot.kit.invokeActionKeys),
      sparkFormBias: spot.kit.sparkFormBias?.trim() || undefined,
      sparkIdeaStyle: spot.kit.sparkIdeaStyle?.trim() || undefined,
    },
    savedAt: now,
  }
  const rest = items.filter(
    (row) =>
      row.id !== entry.id &&
      row.title.toLowerCase() !== entry.title.toLowerCase(),
  )
  return [entry, ...rest].slice(0, IDEA_KEEP_CAP)
}

export function dropKeptIdea(
  items: readonly KeptIdea[],
  id: string,
): KeptIdea[] {
  const key = id.trim()
  if (!key) return [...items]
  return items.filter((row) => row.id !== key)
}

export function keptIdeaCardText(item: Pick<KeptIdea, 'title' | 'body'>): string {
  const title = item.title.trim()
  const body = item.body.trim()
  if (title && body) return `${title}\n${body}`
  return title || body
}

/** Restore mix + kit onto the create draft before executing a saved idea. */
export function keptIdeaDraftPatch(item: KeptIdea): {
  capabilityIds: string[]
  invokeActionKeys: string[]
  sparkPicks: string[]
  sparkFormBias?: string
  sparkIdeaStyle?: string
} {
  return {
    capabilityIds: [...item.kit.capabilityIds],
    invokeActionKeys: [...item.kit.invokeActionKeys],
    sparkPicks: item.mix.trim() ? [item.mix.trim()] : [],
    sparkFormBias: item.kit.sparkFormBias,
    sparkIdeaStyle: item.kit.sparkIdeaStyle,
  }
}
