/** Kernel boot has no wire plugins. Shipping builds use protocolWires.generated.ts. */
import type { ProtocolWire } from './protocolWireRegistry.ts'

export const PROTOCOL_WIRES: readonly ProtocolWire[] = []
