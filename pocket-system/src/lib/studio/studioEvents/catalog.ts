export type StudioEventSource = 'model' | 'host'

export type StudioActionDef = {
  id: string
  emit: StudioEventSource[]
  effects: string[]
}

export const STUDIO_EVENT_CATALOG: readonly StudioActionDef[] = [
  { id: 'studio.ask', emit: ['model'], effects: ['pause', 'transcript'] },
  { id: 'studio.ask.dismiss', emit: ['host'], effects: ['resume'] },
  { id: 'studio.plan.write', emit: ['model'], effects: ['gate.plan'] },
  { id: 'studio.plan.revise', emit: ['model'], effects: ['gate.plan'] },
  { id: 'studio.plan.quote', emit: ['host'], effects: ['quote.set'] },
  { id: 'studio.spec.quote', emit: ['host'], effects: ['quote.set'] },
  {
    id: 'studio.app.make',
    emit: ['host'],
    effects: ['gate.app', 'gate.plan', 'hint.make'],
  },
  {
    id: 'studio.app.modify',
    emit: ['host'],
    effects: ['gate.app', 'hint.modify'],
  },
  {
    id: 'studio.turn.finish',
    emit: ['model', 'host'],
    effects: ['seal'],
  },
  { id: 'studio.idea.adopt', emit: ['host'], effects: ['transcript'] },
  { id: 'studio.run.continue', emit: ['host'], effects: ['resume'] },
  { id: 'studio.http_gateway.setup', emit: ['host'], effects: ['resume'] },
]

const BY_ID = new Map(STUDIO_EVENT_CATALOG.map((row) => [row.id, row]))

export function studioActionDef(id: string): StudioActionDef | undefined {
  return BY_ID.get(id)
}

export function studioActionExists(id: string): boolean {
  return BY_ID.has(id)
}

export function studioActionCanEmit(
  id: string,
  from: StudioEventSource,
): boolean {
  return Boolean(BY_ID.get(id)?.emit.includes(from))
}

export function isHostEmittableAction(id: string): boolean {
  return studioActionCanEmit(id, 'host')
}

export function studioPlanGateAction(
  hadUsablePlan: boolean,
): 'studio.plan.write' | 'studio.plan.revise' {
  return hadUsablePlan ? 'studio.plan.revise' : 'studio.plan.write'
}
