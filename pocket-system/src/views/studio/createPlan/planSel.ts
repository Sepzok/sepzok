export type PlanSel =
  | { kind: 'meta'; field: 'name' | 'icon' | 'description' }
  | { kind: 'group'; groupId: string }
  | { kind: 'item'; groupId: string; itemId: string }
  | { kind: 'need'; groupId: string; itemId: string; needId: string }
