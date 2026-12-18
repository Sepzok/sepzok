import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))

export type Actor2dPoseApi = {
  evaluate: (bundle: unknown, input?: unknown) => Record<string, unknown>
  validateBundle: (bundle: unknown) => unknown
  listMotions: (bundle: unknown) => string[]
  firstLoopingMotion: (bundle: unknown) => string
  listParams: (bundle: unknown) => string[]
  listExpressions: (bundle: unknown) => string[]
  listVisemes: (bundle: unknown) => string[]
  mapSpeechToViseme: (bundle: unknown, input: unknown) => string
  paramsByRole: (bundle: unknown, role: string) => string[]
  tapMotionName: (bundle: unknown) => string
  clipContains: (
    bundle: unknown,
    pose: unknown,
    partId: string,
    point: [number, number],
  ) => boolean
  DEFAULT_PHYSICS_DT: number
}

export function loadPose(): Actor2dPoseApi {
  const src = readFileSync(
    join(here, '../webgl-shared/actor2dPose.js'),
    'utf8',
  )
  const g = globalThis as typeof globalThis & { PocketActor2DPose?: Actor2dPoseApi }
  const fn = new Function(src)
  fn()
  if (!g.PocketActor2DPose) {
    throw new Error('PocketActor2DPose 未挂到 globalThis')
  }
  return g.PocketActor2DPose
}
