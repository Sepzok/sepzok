/**
 * Empty stand-in for sepzok-draw / sepzok-voxel when shipping builds omit host modules.
 * Named exports must exist: static imports (e.g. bridgeHost → chunkKey) would otherwise
 * blank the whole host SPA under commercial / VITE_HOST_MODULES=0.
 */

export default {}

/** Voxel core */
export function chunkKey(_x?: number, _y?: number, _z?: number): string {
  return '0,0,0'
}
export function meshChunk(..._args: unknown[]): null {
  return null
}
export function raycast(..._args: unknown[]): null {
  return null
}
export class VoxelWorld {
  constructor(..._args: unknown[]) {}
}

/** Voxel agent / world / shell */
export class VoxelAgent {
  constructor(..._args: unknown[]) {}
}
export function generateIsland(..._args: unknown[]): null {
  return null
}
export function inspectPvox(..._args: unknown[]): null {
  return null
}
export function VoxelShell(_props?: unknown): null {
  return null
}

/** Draw core / shell */
export type DrawDoc = Record<string, unknown>
export type SpriteResult = Record<string, unknown>
export function parseDrawDoc(..._args: unknown[]): null {
  return null
}
export function serializeDoc(..._args: unknown[]): string {
  return '{}'
}
export function exportActorParts(..._args: unknown[]): null {
  return null
}
export function exportPngBase64(..._args: unknown[]): string {
  return ''
}
export function exportSheet(..._args: unknown[]): null {
  return null
}
export function emptyDoc(..._args: unknown[]): Record<string, unknown> {
  return {}
}
export function DrawShell(_props?: unknown): null {
  return null
}
