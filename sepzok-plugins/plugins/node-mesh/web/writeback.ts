/**
 * Studio writeback: push tip to the bound Environment after local putApp.
 * local → disk only; peer → OAP package import; cloud → CloudCapabilityProvider.putApp.
 */
import type { PocketApp } from '../../../src/types.ts'
import { recordLocalFeatureEdition } from '../../../src/lib/openApp/edition/index.ts'
import {
  isOpenAppReplicaAvailable,
  pushPackageToPeer,
  pushPeerPackage,
} from '../../../src/lib/replicaBridge.ts'
import { pocketAppToOpenAppPack } from '../../../src/lib/openApp/toOpenApp.ts'
import {
  LOCAL_ENV_ID,
  parseEnvId,
} from '../../../src/lib/environment/ids.ts'
import { EnvironmentError } from '../../../src/lib/environment/types.ts'
import {
  bindingForCloudProvider,
  bindingForPeerOrigin,
  defaultBinding,
  normalizeBinding,
  stampAppBinding,
  type AppBinding,
  type WritebackOpts,
  type WritebackResult,
} from '../../../src/lib/meshBridge.ts'

export {
  bindingForCloudProvider,
  bindingForPeerOrigin,
  defaultBinding,
  normalizeBinding,
  stampAppBinding,
}
export type { AppBinding, WritebackOpts, WritebackResult }

/**
 * After local disk putApp: register edition tip, then push to bound env when not local.
 * Pack is the current app files (whole replace on peer/cloud — no three-way merge).
 */
export async function writebackBoundEnvironment(
  app: PocketApp,
  _opts?: WritebackOpts,
): Promise<WritebackResult> {
  const binding = normalizeBinding(app.binding) ?? defaultBinding()
  const parsed = parseEnvId(binding.envId)

  if (app.packageKey?.trim()) {
    try {
      recordLocalFeatureEdition({
        packageKey: app.packageKey.trim(),
        files: app.files || {},
        packageVersion: app.packageVersion,
      })
    } catch {
      /* edition store optional */
    }
  }

  if (parsed.kind === 'local') return { kind: 'local' }

  const pack = pocketAppToOpenAppPack(app)
  const packJson = JSON.stringify(pack)

  if (parsed.kind === 'peer') {
    const bondId = parsed.bondId
    if (isOpenAppReplicaAvailable()) {
      await pushPeerPackage({ peerOrigin: bondId, packJson })
      return { kind: 'peer', bondId, pushed: true }
    }
    throw new EnvironmentError(
      'peer_unreachable',
      `peer writeback requires paired replica: ${bondId}`,
    )
  }

  throw new EnvironmentError('cloud_library_retired', '官方活目录已停用')
}

/** Unit-test / web mock path: HTTP push with an explicit pair token. */
export async function writebackPeerViaHttp(opts: {
  app: PocketApp
  remoteBaseUrl: string
  remoteToken: string
}): Promise<WritebackResult> {
  const pack = pocketAppToOpenAppPack(opts.app)
  await pushPackageToPeer({
    pack: pack as unknown as Record<string, unknown>,
    remoteBaseUrl: opts.remoteBaseUrl,
    remoteToken: opts.remoteToken,
  })
  const parsed = parseEnvId(
    normalizeBinding(opts.app.binding)?.envId ?? LOCAL_ENV_ID,
  )
  if (parsed.kind !== 'peer') {
    throw new EnvironmentError('bad_env', 'expected peer binding for HTTP push')
  }
  return { kind: 'peer', bondId: parsed.bondId, pushed: true }
}
