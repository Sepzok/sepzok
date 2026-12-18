import { resolveActive } from '../../../../src/lib/capability/hostPluginState.ts'
import { HOST_SPACES } from '../../../../src/lib/capability/hostSpaces.ts'
import type { HostPlugin } from '../../../../src/lib/capability/hostPluginTypes.ts'
import type { HostUnitRegistration } from '../../../../src/lib/capability/hostUnitRegistration.ts'
import type { HostContribution } from '../../../../src/lib/capability/contributions.ts'
import { attachMeshBridge } from '../../../../src/lib/meshBridge.ts'
import * as materialTodos from '../materialTodos.ts'
import * as peerActionHost from '../peerActionHost.ts'
import { messages } from '../i18n/index.ts'

export const hostPlugin: HostPlugin = {
  resolveState: resolveActive,
  id: 'node-mesh-actions',
  kind: 'capability',
  space: HOST_SPACES.nodeMeshActions,
  provides: [HOST_SPACES.nodeMeshActions],
  requires: [HOST_SPACES.nodeMesh],
  layer: 'L0',
  titleKey: 'settings.hostPlugin.nodeMeshActions.title',
  summaryKey: 'settings.hostPlugin.nodeMeshActions.summary',
}

const meshActionsContributions: HostContribution[] = [
  {
    point: 'mesh.direction',
    id: 'actions',
    pluginId: 'node-mesh-actions',
    order: 40,
    meshDirection: {
      slots: [],
    },
  },
]

export const hostRegistration: HostUnitRegistration = {
  messages,
  contributions: meshActionsContributions,
  install() {
    attachMeshBridge({
      installPeerActionHost: peerActionHost.installPeerActionHost,
      readMaterialTodoSnapshot: materialTodos.readMaterialTodoSnapshot,
      subscribeMaterialTodos: materialTodos.subscribeMaterialTodos,
      materialTodoCount: materialTodos.materialTodoCount,
      refreshMaterialTodoBadges: materialTodos.refreshMaterialTodoBadges,
      submitMaterialCapture: materialTodos.submitMaterialCapture,
      fulfillFirstMaterialTodo: materialTodos.fulfillFirstMaterialTodo,
    })
  },
}
