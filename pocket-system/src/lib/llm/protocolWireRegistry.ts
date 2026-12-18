/**
 * Kernel registry of HTTP protocol wires. Kernel code only knows neutral ids
 * (`chat_completions`, `messages`); each wire plugin supplies its own
 * `protocolWire` object through the generated index, which is imported
 * statically so legacy provider kinds migrate before settings are read.
 */
import { PROTOCOL_WIRES as GENERATED_WIRES } from './protocolWires.generated.ts'

export type ProtocolWirePostOptions = {
  baseUrl: string
  apiKey: string
  body: Record<string, unknown>
  signal?: AbortSignal
  fetchImpl?: typeof fetch
}

export type ProtocolWire = {
  /** Neutral id used by the kernel, e.g. `chat_completions` or `messages`. */
  id: string
  /** Provider kinds persisted by older builds that map onto this wire. */
  legacyKinds: readonly string[]
  /** `provider` value for the host gateway connection built for this wire. */
  gatewayProvider: string
  /** Route path the gateway exposes for this wire. */
  gatewayPath: string
  /** Extra static headers the gateway credential needs for this wire. */
  gatewayHeaders: Readonly<Record<string, string>>
  /** Request URL for a provider base URL. */
  url(baseUrl: string): string
  /** Request headers for an API key. */
  headers(apiKey: string): Record<string, string>
  /** Buffered request; returns the wire's response as `{ status, text }`. */
  post(options: ProtocolWirePostOptions): Promise<{ status: number; text: string }>
}

type Index = {
  wires: readonly ProtocolWire[]
  byId: Map<string, ProtocolWire>
  byLegacy: Map<string, string>
}

function buildIndex(wires: readonly ProtocolWire[]): Index {
  const byId = new Map<string, ProtocolWire>()
  const byLegacy = new Map<string, string>()
  for (const wire of wires) {
    if (byId.has(wire.id)) throw new Error(`duplicate protocol wire id: ${wire.id}`)
    byId.set(wire.id, wire)
  }
  for (const wire of wires) {
    for (const legacy of wire.legacyKinds) {
      if (byId.has(legacy)) throw new Error(`protocol wire legacy kind collides with id: ${legacy}`)
      const owner = byLegacy.get(legacy)
      if (owner !== undefined) throw new Error(`duplicate protocol wire legacy kind: ${legacy}`)
      byLegacy.set(legacy, wire.id)
    }
  }
  return { wires, byId, byLegacy }
}

let index: Index = buildIndex(GENERATED_WIRES)

/** Test hook: replace the wire list. Production code never calls this. */
export function __setProtocolWiresForTests(wires: readonly ProtocolWire[]): void {
  index = buildIndex(wires)
}

export function listProtocolWires(): readonly ProtocolWire[] {
  return index.wires
}

export function protocolWireById(id: string): ProtocolWire {
  const wire = index.byId.get(id)
  if (!wire) throw new Error(`protocol wire not registered: ${id}`)
  return wire
}

/**
 * Non-throwing lookup for static module-level descriptors. Kernel boot has no
 * wire plugins, so those descriptors may be read before any wire is registered.
 * Request paths must use `protocolWireById`, which fails loudly.
 */
export function findProtocolWire(id: string): ProtocolWire | undefined {
  return index.byId.get(id)
}

/** Maps a persisted legacy kind to its wire id. Unknown values are returned unchanged. */
export function canonicalProviderKind(kind: string): string {
  return index.byLegacy.get(kind) ?? kind
}

/** True when `kind` is the id of a registered protocol wire. */
export function isByokHttpProviderKind(kind: string | undefined): boolean {
  return kind !== undefined && index.byId.has(kind)
}
