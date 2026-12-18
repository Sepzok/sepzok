export type CreatePlanQuoteSource = 'plan' | 'spec'

export type CreatePlanQuoteTarget =
  | {
      kind: 'item'
      groupId: string
      itemId: string
      index: number
      groupTitle: string
    }
  | { kind: 'group'; groupId: string }
  | { kind: 'meta'; field: 'name' | 'icon' | 'description' | 'group' }
  | { kind: 'outOfScope'; index: number }
  | { kind: 'specPurpose' }
  | { kind: 'specFeature'; index: number }
  | { kind: 'specOutOfScope'; index: number }

export type CreatePlanQuote = {
  source: CreatePlanQuoteSource
  label: string
  target?: CreatePlanQuoteTarget
}

export type CreatePlanQuotePayload = {
  label?: string
  kind?: string
  groupId?: string
  itemId?: string
  groupTitle?: string
  index?: number
  field?: string
}

function clipIndex(value: number | undefined): number | undefined {
  if (typeof value !== 'number' || !Number.isFinite(value)) return undefined
  const n = Math.floor(value)
  return n >= 1 ? n : undefined
}

export function createPlanQuoteTargetKey(
  target: CreatePlanQuoteTarget | undefined,
): string {
  if (!target) return ''
  switch (target.kind) {
    case 'item':
      return `item:${target.itemId}`
    case 'group':
      return `group:${target.groupId}`
    case 'meta':
      return `meta:${target.field}`
    case 'outOfScope':
      return `out:${target.index}`
    case 'specPurpose':
      return 'spec:purpose'
    case 'specFeature':
      return `spec:feature:${target.index}`
    case 'specOutOfScope':
      return `spec:out:${target.index}`
  }
}

export function createPlanQuotesEqual(
  a: CreatePlanQuote | null | undefined,
  b: CreatePlanQuote | null | undefined,
): boolean {
  if (!a && !b) return true
  if (!a || !b) return false
  if (a.source !== b.source) return false
  if (a.target || b.target) {
    return createPlanQuoteTargetKey(a.target) === createPlanQuoteTargetKey(b.target)
  }
  return a.label === b.label
}

export function createPlanQuoteMatches(
  quote: CreatePlanQuote | null | undefined,
  source: CreatePlanQuoteSource,
  target: CreatePlanQuoteTarget,
): boolean {
  if (!quote || quote.source !== source) return false
  if (quote.target) {
    return createPlanQuoteTargetKey(quote.target) === createPlanQuoteTargetKey(target)
  }
  return false
}

export function toggleCreatePlanQuote(
  current: CreatePlanQuote | null | undefined,
  next: CreatePlanQuote,
): CreatePlanQuote | null {
  return createPlanQuotesEqual(current, next) ? null : next
}

export function serializeCreatePlanQuotePayload(
  quote: CreatePlanQuote,
): CreatePlanQuotePayload {
  const payload: CreatePlanQuotePayload = { label: quote.label }
  const target = quote.target
  if (!target) return payload
  payload.kind = target.kind
  if (target.kind === 'item') {
    payload.groupId = target.groupId
    payload.itemId = target.itemId
    payload.index = target.index
    payload.groupTitle = target.groupTitle
  } else if (target.kind === 'group') {
    payload.groupId = target.groupId
  } else if (target.kind === 'meta') {
    payload.field = target.field
  } else if (
    target.kind === 'outOfScope' ||
    target.kind === 'specFeature' ||
    target.kind === 'specOutOfScope'
  ) {
    payload.index = target.index
  }
  return payload
}

function parseTarget(
  source: CreatePlanQuoteSource,
  payload: CreatePlanQuotePayload,
): CreatePlanQuoteTarget | undefined {
  const kind = String(payload.kind || '').trim()
  if (source === 'spec') {
    if (kind === 'specFeature') {
      const index = clipIndex(payload.index)
      if (index) return { kind: 'specFeature', index }
    }
    if (kind === 'specOutOfScope') {
      const index = clipIndex(payload.index)
      if (index) return { kind: 'specOutOfScope', index }
    }
    if (kind === 'specPurpose') return { kind: 'specPurpose' }
    return undefined
  }
  if (kind === 'item') {
    const itemId = String(payload.itemId || '').trim()
    const groupId = String(payload.groupId || '').trim()
    const index = clipIndex(payload.index)
    if (!itemId || !groupId || !index) return undefined
    return {
      kind: 'item',
      itemId,
      groupId,
      index,
      groupTitle: String(payload.groupTitle || '').trim(),
    }
  }
  if (kind === 'group') {
    const groupId = String(payload.groupId || '').trim()
    if (!groupId) return undefined
    return { kind: 'group', groupId }
  }
  if (kind === 'meta') {
    const field = String(payload.field || '').trim()
    if (
      field === 'name' ||
      field === 'icon' ||
      field === 'description' ||
      field === 'group'
    ) {
      return { kind: 'meta', field }
    }
    return undefined
  }
  if (kind === 'outOfScope') {
    const index = clipIndex(payload.index)
    if (index) return { kind: 'outOfScope', index }
  }
  return undefined
}

export function parseCreatePlanQuotePayload(
  source: CreatePlanQuoteSource,
  payload: CreatePlanQuotePayload | null | undefined,
): CreatePlanQuote | null {
  const label = String(payload?.label || '').trim()
  if (!label || !payload) return null
  const target = parseTarget(source, payload)
  return target ? { source, label, target } : { source, label }
}

function quoteHead(
  quote: CreatePlanQuote,
  locale: 'zh-CN' | 'en',
): string {
  const target = quote.target
  if (quote.source === 'spec') {
    if (target?.kind === 'specFeature') {
      return locale === 'en'
        ? `Blueprint: item ${target.index} "${quote.label}"`
        : `蓝图：第${target.index}条 「${quote.label}」`
    }
    if (target?.kind === 'specOutOfScope') {
      return locale === 'en'
        ? `Blueprint out of scope ${target.index}: ${quote.label}`
        : `蓝图：先不做第${target.index}条 「${quote.label}」`
    }
    return locale === 'en' ? `Blueprint: ${quote.label}` : `蓝图：${quote.label}`
  }
  if (target?.kind === 'item') {
    const group = target.groupTitle.trim()
    const id = target.itemId
    if (locale === 'en') {
      const where = group
        ? `${group} item ${target.index}`
        : `item ${target.index}`
      return `Plan: ${where} id:${id} "${quote.label}"`
    }
    const where = group ? `${group}第${target.index}条` : `第${target.index}条`
    return `计划：${where} id:${id} 「${quote.label}」`
  }
  if (target?.kind === 'outOfScope') {
    return locale === 'en'
      ? `Plan out of scope ${target.index}: ${quote.label}`
      : `计划：先不做第${target.index}条 「${quote.label}」`
  }
  if (target?.kind === 'group') {
    return locale === 'en'
      ? `Plan group id:${target.groupId} "${quote.label}"`
      : `计划：分组 id:${target.groupId} 「${quote.label}」`
  }
  return locale === 'en' ? `Plan: ${quote.label}` : `计划：${quote.label}`
}

export function formatCreatePlanQuoteChip(
  quote: CreatePlanQuote,
  locale: 'zh-CN' | 'en' = 'zh-CN',
): string {
  if (quote.source === 'spec') {
    if (quote.target?.kind === 'specFeature') {
      return locale === 'en'
        ? `${quote.target.index}. ${quote.label}`
        : `第${quote.target.index}条 · ${quote.label}`
    }
    return locale === 'en' ? `Blueprint · ${quote.label}` : `蓝图 · ${quote.label}`
  }
  if (quote.target?.kind === 'item') {
    return locale === 'en'
      ? `${quote.target.index}. ${quote.label}`
      : `第${quote.target.index}条 · ${quote.label}`
  }
  return quote.label
}

/** Host quote for send: write the ref now so a stale composer send cannot keep the previous row. */
export function writeCreatePlanQuoteRef(
  ref: { current: CreatePlanQuote | null },
  next: CreatePlanQuote | null | ((cur: CreatePlanQuote | null) => CreatePlanQuote | null),
): CreatePlanQuote | null {
  const resolved = typeof next === 'function' ? next(ref.current) : next
  ref.current = resolved
  return resolved
}

export function formatCreatePlanQuoteUserText(
  quote: CreatePlanQuote,
  userText: string,
  locale: 'zh-CN' | 'en' = 'zh-CN',
): string {
  const prefix = quoteHead(quote, locale)
  const body = userText.trim()
  return body ? `${prefix}\n${body}` : prefix
}
