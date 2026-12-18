export type ArtMediaKind = 'image' | 'audio' | 'model' | 'other'

export interface ArtMediaMeta {
  id: string
  title: string
  description: string
  tags: string[]
  kind: ArtMediaKind
  mime: string
  ext: string
  bytes: number
  sha256: string
  createdAt: number
  updatedAt: number
}

export interface EnsureArtMediaResult {
  id: string
  workspacePath: string
  mime: string
  ext: string
  bytes: number
  sha256: string
  written: boolean
  /** Body before this call replaced it. Set when written. */
  previousBody?: string | null
  /** data URL (or JSON text for gltf+json) stored at workspacePath */
  dataUrlPreview: string
}
