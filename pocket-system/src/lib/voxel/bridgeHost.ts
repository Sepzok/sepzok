import { pluginRouteEnabled } from '../capability/pluginRoutes.assembled.ts'
import { chunkKey, meshChunk, raycast, type VoxelWorld } from 'sepzok-voxel/core'
import type { VoxelAgent } from 'sepzok-voxel/agent'

const STAGE_WORLD_ID = 'stage'
const RATE_WINDOW_MS = 10_000
/** Overlay boot (palace / house) is a burst of region ops, not 8 probes. */
export const VOXEL_BRIDGE_MUTATION_BURST = 64
const RATE_FREE_METHODS = new Set([
  'current',
  'createWorld',
  'listMaterials',
  'listStamps',
  'listMarkers',
  'getBlock',
  'raycast',
  'getMesh',
  'dispose',
])
const MAX_MESH_CHUNKS = 8
const QUALITIES = ['low', 'balanced', 'showcase'] as const

export type VoxelStageHandle = {
  world: VoxelWorld
  agent: VoxelAgent
  setQuality(quality: (typeof QUALITIES)[number]): void
  look(dx: number, dy: number): void
  pickScreen?(
    clientX: number,
    clientY: number,
  ): {
    point: { x: number; y: number; z: number }
    material: string
    normal: [number, number, number]
  } | null
}

type StageBinding = {
  sandbox: VoxelStageHandle
  quality: (typeof QUALITIES)[number]
  disposed: boolean
  token: number
}

const stages = new Map<string, StageBinding>()
const appCallTimes = new Map<string, number[]>()
let moduleEnabledOverride: boolean | null = null
let nextToken = 1

export function setVoxelModuleEnabledForTests(on: boolean | null): void {
  moduleEnabledOverride = on
}

export function bindVoxelStage(appId: string, sandbox: VoxelStageHandle, quality: (typeof QUALITIES)[number] = 'balanced'): void {
  const id = appId.trim()
  if (!id) throw new Error('需要有效的应用标识')
  appCallTimes.delete(id)
  stages.set(id, { sandbox, quality, disposed: false, token: nextToken++ })
}

export function unbindVoxelStage(appId: string): void {
  stages.delete(appId)
  appCallTimes.delete(appId)
}

export function disposeVoxelBridgeApp(appId: string): void {
  unbindVoxelStage(appId)
}

export function resetVoxelBridgeForTests(): void {
  stages.clear()
  appCallTimes.clear()
  moduleEnabledOverride = null
}

export function voxelStageWorldToken(appId: string): number | null {
  const stage = stages.get(appId)
  return stage && !stage.disposed ? stage.token : null
}

function noteAppCall(appId: string, method: string): void {
  if (RATE_FREE_METHODS.has(method)) return
  const now = Date.now()
  const times = (appCallTimes.get(appId) ?? []).filter((at) => now - at < RATE_WINDOW_MS)
  if (times.length >= VOXEL_BRIDGE_MUTATION_BURST) {
    throw new Error('方块世界请求过于频繁')
  }
  times.push(now)
  appCallTimes.set(appId, times)
}

function voxelModuleEnabled(): boolean {
  return moduleEnabledOverride ?? pluginRouteEnabled('voxel')
}

function unwrapAgent(raw: string): unknown {
  const parsed = JSON.parse(raw) as { ok?: boolean; message?: string }
  if (parsed && parsed.ok === false) {
    throw new Error(parsed.message || '方块世界操作失败')
  }
  return parsed
}

function hasRawCubePayload(params: Record<string, unknown>): boolean {
  for (const key of ['voxels', 'blocks', 'cube', 'cells', 'chunks']) {
    const value = params[key]
    if (Array.isArray(value) && value.length > 0) return true
  }
  return false
}

function requireStage(appId: string): StageBinding {
  const stage = stages.get(appId)
  if (!stage || stage.disposed) throw new Error('舞台尚未打开')
  return stage
}

export async function handleVoxelBridgeRequest(
  appId: string,
  method: string,
  params: Record<string, unknown> = {},
): Promise<unknown> {
  if (!voxelModuleEnabled()) {
    throw new Error('方块世界模块未开启')
  }
  if (!appId.trim()) throw new Error('需要有效的应用标识')
  if (hasRawCubePayload(params)) {
    throw new Error('不要把 raw 立方或区块数组传过桥，改用区域操作')
  }
  noteAppCall(appId, method)

  if (method === 'current' || method === 'createWorld') {
    const qualityRaw = params.quality
    if (
      qualityRaw !== undefined &&
      (typeof qualityRaw !== 'string' || !QUALITIES.includes(qualityRaw as (typeof QUALITIES)[number]))
    ) {
      throw new Error('画质只能是 low、balanced 或 showcase')
    }
    const stage = requireStage(appId)
    if (QUALITIES.includes(qualityRaw as (typeof QUALITIES)[number])) {
      const quality = qualityRaw as (typeof QUALITIES)[number]
      stage.quality = quality
      stage.sandbox.setQuality(quality)
    }
    return { worldId: STAGE_WORLD_ID, quality: stage.quality, token: stage.token }
  }

  const known = [
    'listMaterials',
    'listStamps',
    'defineMaterial',
    'setRegion',
    'carve',
    'fill',
    'generateRegion',
    'placeStamp',
    'setMarker',
    'listMarkers',
    'lookAt',
    'projectMarker',
    'getBlock',
    'raycast',
    'setTime',
    'getMesh',
    'dispose',
  ]
  if (!known.includes(method)) throw new Error(`未知方法：${method}`)

  const worldId = typeof params.worldId === 'string' ? params.worldId : STAGE_WORLD_ID
  if (worldId && worldId !== STAGE_WORLD_ID) throw new Error('世界不存在或已关闭')
  const stage = requireStage(appId)
  const { sandbox } = stage
  const { world, agent } = sandbox

  if (method === 'dispose') {
    stage.disposed = true
    return { ok: true }
  }
  if (method === 'listMaterials') {
    return unwrapAgent(agent.execute('list_materials', params))
  }
  if (method === 'listStamps') {
    return unwrapAgent(agent.execute('list_stamps', params))
  }
  if (method === 'defineMaterial') {
    return unwrapAgent(agent.execute('define_material', params))
  }
  if (method === 'setRegion') {
    return unwrapAgent(agent.execute('set_region', params))
  }
  if (method === 'fill') {
    return unwrapAgent(agent.execute('fill', params))
  }
  if (method === 'carve') {
    return unwrapAgent(agent.execute('carve', params))
  }
  if (method === 'generateRegion') {
    return unwrapAgent(agent.execute('generate_region', params))
  }
  if (method === 'placeStamp') {
    return unwrapAgent(agent.execute('place_stamp', params))
  }
  if (method === 'setMarker') {
    return unwrapAgent(agent.execute('set_marker', params))
  }
  if (method === 'listMarkers') {
    return unwrapAgent(agent.execute('list_markers', params))
  }
  if (method === 'lookAt') {
    return unwrapAgent(agent.execute('look_at', params))
  }
  if (method === 'projectMarker') {
    return unwrapAgent(agent.execute('project_marker', params))
  }
  if (method === 'getBlock') {
    const position = params.position as { x?: number; y?: number; z?: number } | undefined
    if (!position || ![position.x, position.y, position.z].every((n) => typeof n === 'number')) {
      throw new Error('getBlock 需要 position')
    }
    const id = world.getBlock(position.x!, position.y!, position.z!)
    return { id, name: world.materials.get(id)?.name ?? 'air', token: stage.token }
  }
  if (method === 'raycast') {
    const origin = params.origin as { x?: number; y?: number; z?: number } | undefined
    const direction = params.direction as { x?: number; y?: number; z?: number } | undefined
    if (!origin || !direction) throw new Error('raycast 需要 origin 与 direction')
    return raycast(
      world,
      [Number(origin.x), Number(origin.y), Number(origin.z)],
      [Number(direction.x), Number(direction.y), Number(direction.z)],
      typeof params.maxDistance === 'number' ? params.maxDistance : 8,
    )
  }
  if (method === 'setTime') {
    const timeOfDay =
      typeof params.timeOfDay === 'number'
        ? params.timeOfDay
        : typeof params.hours === 'number'
          ? params.hours / 24
          : null
    if (timeOfDay == null) throw new Error('setTime 需要 timeOfDay')
    return unwrapAgent(agent.execute('set_time', { timeOfDay }))
  }
  if (method === 'getMesh') {
    const keys = world.chunksInUse().slice(0, MAX_MESH_CHUNKS)
    return {
      quality: stage.quality,
      token: stage.token,
      chunks: keys.map((chunk) => {
        const meshes = meshChunk(world, chunk.coord)
        return {
          key: chunkKey(chunk.coord.x, chunk.coord.y, chunk.coord.z),
          opaqueFaces: meshes.opaque.faceCount,
          waterFaces: meshes.water.faceCount,
          glassFaces: meshes.glass.faceCount,
        }
      }),
    }
  }
  throw new Error(`未知方法：${method}`)
}
