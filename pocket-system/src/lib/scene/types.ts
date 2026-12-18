/** Scene composition: ports, payloads, wires, host-rendered scenes. */

export type PortPayloadType =
  | 'text'
  | 'url'
  | 'image'
  | 'sharePayload'
  | 'periodRef'
  | 'data'

export type PortDirection = 'input' | 'output'

export type PortHostNotice = 'offer-open' | 'none'

export interface PortDecl {
  id: string
  direction: PortDirection
  payloadType: PortPayloadType
  /** Required when payloadType === 'data' */
  mimeType?: string
  /** Input may accept OS share via the same router */
  from?: 'os-share'
  label?: string
  /** Input: classic `handlePort` script the host runs when the app is not open. */
  handler?: string
  /** Host chrome after a background write. Default offer-open. */
  hostNotice?: PortHostNotice
}

export type PortPayload =
  | { type: 'text'; text: string }
  | { type: 'url'; url: string; title?: string }
  | { type: 'image'; dataUrl: string; mimeType: string }
  | {
      type: 'sharePayload'
      mimeType: string
      text?: string
      url?: string
      image?: { mimeType: string; dataUrl: string }
    }
  | { type: 'periodRef'; periodId: string; label?: string }
  | { type: 'data'; mimeType: string; json: Record<string, unknown> }

export const POCKET_MIME = {
  material: 'application/vnd.pocket.material+json',
  requirement: 'application/vnd.pocket.requirement+json',
  task: 'application/vnd.pocket.task+json',
  acceptance: 'application/vnd.pocket.acceptance+json',
  studentRef: 'application/vnd.pocket.studentRef+json',
  teachingNote: 'application/vnd.pocket.teachingNote+json',
  excerpt: 'application/vnd.pocket.excerpt+json',
  lifePlanItem: 'application/vnd.pocket.lifePlanItem+json',
  journalEntry: 'application/vnd.pocket.journalEntry+json',
} as const

export interface SceneDepend {
  packageKey: string
  versionRange: string
}

export interface SceneSlot {
  id: string
  title: string
  packageKey: string
  subtitle?: string
}

export interface SceneWireEnd {
  packageKey: string
  portId: string
}

export interface SceneWire {
  from: SceneWireEnd
  to: SceneWireEnd
}

export interface SceneChrome {
  tabs: string[]
}

export interface ScenePolicy {
  missingDepend?: 'showGap' | 'block'
  autoDeliver?: 'wiresOnly'
}

export type SceneKind = 'home' | 'compose'

export interface PocketScene {
  id: string
  name: string
  description: string
  /** Stable builtin id e.g. pocket.scene.delivery-desk */
  sceneKey?: string
  /** home = iframe surface; compose = slot cards + wires */
  kind?: SceneKind
  /**
   * Paired host skin for this scene.
   * home scenes: usually required (scene = home + skin).
   * compose scenes: optional; when set, selectScene also applies the skin.
   */
  skinId?: string
  /** Bound home app when kind === 'home' */
  homeAppId?: string
  /** Builtin home preset when kind === 'home' */
  homePresetId?: string
  depends: SceneDepend[]
  slots: SceneSlot[]
  chrome?: SceneChrome
  wires: SceneWire[]
  policy?: ScenePolicy
  createdAt: number
  updatedAt: number
}

export interface PocketScenePackage {
  format: 'sepzap-scene'
  version: 1
  exportedAt: string
  scene: Omit<PocketScene, 'id' | 'createdAt' | 'updatedAt'> & {
    id?: string
    sceneKey?: string
  }
}

export interface PendingDelivery {
  id: string
  targetAppId: string
  packageKey: string
  portId: string
  payload: PortPayload
  createdAt: number
  /** Absolute deadline ms */
  expiresAt: number
}

export interface PortEmitRequest {
  portId: string
  payload: PortPayload
  preferredPackageKey?: string
  /** Default true: open the target after enqueue. false = silent inbox. */
  open?: boolean
}

export interface PortSnapshot {
  packageKey: string
  portId: string
  payload: PortPayload
  updatedAt: number
}

export interface PortPullRequest {
  packageKey: string
  portId: string
}

export interface PortCandidate {
  appId: string
  name: string
  packageKey: string
  portId: string
  label: string
}

export type PortEmitResult =
  | { kind: 'delivered'; appId: string; portId: string }
  | { kind: 'picker'; candidates: PortCandidate[]; deliveryId: string }
  | { kind: 'wired'; appId: string; portId: string }
