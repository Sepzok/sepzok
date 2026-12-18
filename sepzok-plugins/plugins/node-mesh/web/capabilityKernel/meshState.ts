/**
 * Test hooks and local-ready probes for the host mesh.
 * The store lives in the core bridge so slot probes register before this plugin installs.
 */
export type {
  MeshAdvert,
  MeshEnvelope,
  MeshTestHooks,
} from '../../../../src/lib/meshBridge.ts'
export {
  getHostCapabilityMeshTestHooks,
  isLocalHostSlotTrulyReady,
  registerLocalHostSlotProbe,
  setHostCapabilityMeshTestHooks,
} from '../../../../src/lib/meshBridge.ts'
