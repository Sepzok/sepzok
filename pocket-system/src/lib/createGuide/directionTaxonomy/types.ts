/** Fixed direction-word catalog: L0 app | game as siblings. */

export type DirectionTree = 'app' | 'game'

export type DirectionNode = {
  id: string
  tree: DirectionTree
  /** 0 = L0 root (应用|游戏); 1–4 = fixed catalog; ≥5 = session expansion. */
  depth: number
  parentId: string | null
  labelZh: string
  labelEn: string
}

export type DirectionListOpts = {
  /** Omit / null → L0 roots. */
  parentId?: string | null
  tree?: DirectionTree | null
  locale?: 'zh-CN' | 'en'
  limit?: number
  /** Clinic / hospital direction words stay hidden unless the user opted in. */
  allowMedical?: boolean
}

export type DirectionExpandOpts = {
  parentId: string
  /** Session-only L5+ labels (not persisted into the fixed catalog). */
  labels?: readonly string[]
  locale?: 'zh-CN' | 'en'
  limit?: number
}

export type DirectionSampleOpts = {
  locale?: 'zh-CN' | 'en'
  /** Prefer app, game, or both (default both). */
  treeBias?: 'either' | 'utility' | 'game' | null
  /** UI category ids → tree bias / L1 filter. */
  categoryIds?: readonly string[] | null
  exclude?: readonly string[] | null
  /** How many direction labels to return (board pool). Default 20. */
  count?: number
  /** Prefer these depths (default 2–4). */
  minDepth?: number
  maxDepth?: number
  salt?: number
  /** Clinic / hospital direction words stay out of the pool unless opted in. */
  allowMedical?: boolean
}
