declare module 'sepzok-voxel/shell' {
  import type { ComponentType } from 'react'

  export type VoxelChatMessage = {
    role: 'system' | 'user' | 'assistant' | 'tool'
    content: string
    name?: string
    tool_call_id?: string
    tool_calls?: Array<{
      id: string
      type: 'function'
      function: { name: string; arguments: string }
    }>
  }

  export type VoxelHost = {
    kind: 'standalone' | 'pocket'
    title?: string
    chatCompletions?: (
      messages: VoxelChatMessage[],
      tools: unknown[],
    ) => Promise<VoxelChatMessage>
    onBack?: () => void
    onDeliver?: (world: Uint8Array) => Promise<void>
    initialWorld?: Uint8Array
    overlay?: import('react').ReactNode
    hidePlayHud?: boolean
    emptyWorld?: boolean
    simulationPaused?: boolean
    chrome?: 'full' | 'stage'
    onSandboxReady?: (sandbox: {
      world: import('sepzok-voxel/core').VoxelWorld
      agent: import('sepzok-voxel/agent').VoxelAgent
      setQuality: (quality: 'low' | 'balanced' | 'showcase') => void
      look: (dx: number, dy: number) => void
      pickScreen?: (
        clientX: number,
        clientY: number,
      ) => {
        point: { x: number; y: number; z: number }
        material: string
        normal: [number, number, number]
      } | null
    }) => void
    onSandboxDispose?: () => void
  }

  export const VoxelShell: ComponentType<{ host: VoxelHost }>
}

declare module 'sepzok-voxel/styles' {}

declare module 'sepzok-voxel/core' {
  export class VoxelWorld {
    constructor(seed?: number)
    meta: { seed: number; timeOfDay: number; name?: string }
    materials: Map<number, { name: string }>
    getBlock(x: number, y: number, z: number): number
    chunksInUse(): Array<{ coord: { x: number; y: number; z: number } }>
  }
  export function meshChunk(
    world: VoxelWorld,
    coord: { x: number; y: number; z: number },
  ): { opaque: { faceCount: number }; water: { faceCount: number }; glass: { faceCount: number } }
  export function raycast(
    world: VoxelWorld,
    origin: [number, number, number],
    direction: [number, number, number],
    maxDistance?: number,
  ): unknown
  export function chunkKey(x: number, y: number, z: number): string
}

declare module 'sepzok-voxel/agent' {
  import type { VoxelWorld } from 'sepzok-voxel/core'
  export class VoxelAgent {
    constructor(
      world: VoxelWorld,
      lookFrom: () => { origin: [number, number, number]; direction: [number, number, number] },
      pose?: {
        teleport(x: number, y: number, z: number): void
        lookAt(x: number, y: number, z: number): void
        projectMarker(id: string): { visible: false } | { visible: true; x: number; y: number }
      },
    )
    execute(name: string, raw: unknown): string
  }
}

declare module 'sepzok-voxel/world' {
  import type { VoxelWorld } from 'sepzok-voxel/core'
  export type WorldFile = {
    version: number
    seed: number
    timeOfDay: number
    name?: string
    player?: unknown
  }
  export function inspectPvox(
    bytes: Uint8Array,
  ): { files: string[]; worldJson: WorldFile }
  export function generateIsland(world: VoxelWorld, radius?: number): void
}
