import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import { assertSiblingNotAClone } from './src/lib/vendorWorkspace.ts'
import { nearbyPickPlugin } from './scripts/vite-nearby-pick-plugin.mjs'
import { displayLanDevPlugin } from './scripts/vite-display-lan-plugin.mjs'
import { lanRoomDevPlugin } from './scripts/vite-lan-room-plugin.mjs'
import { gatewayDevPlugin } from './scripts/vite-gateway-plugin.mjs'
import { sepzokDataPlugin } from './scripts/vite-sepzok-data-plugin.mjs'
import { sepzokReplicaPlugin } from './scripts/vite-sepzok-replica-plugin.mjs'
import { devLlmPlugin, devSessionPlugin } from './scripts/vite-dev-session-plugin.mjs'
import { onDeviceDesktopPlugin } from './scripts/vite-ondevice-plugin.mjs'
import { packApkDesktopPlugin } from './scripts/vite-pack-apk-plugin.mjs'
import { playerPublisherCopyPlugin } from './scripts/lib/player-publisher-copy.mjs'
import { dshDesktopPlugin } from './scripts/vite-dsh-desktop-plugin.mjs'
import { sepzokSaasPlugin } from './scripts/vite-sepzok-saas-plugin.mjs'
import { resolvePreferOfficialCloudBake } from './src/lib/cloud/preferOfficialCloudDefault.ts'
import { resolveAigcProviderCodeForBake } from './scripts/lib/aigc-shipping-provider-code.mjs'
import {
  illustratedHelpVitePlugin,
  surfaceShipsIllustratedHelp,
} from './scripts/lib/help-media-assets.mjs'
import {
  sherpaPublicVitePlugin,
  surfaceShipsSherpaPublic,
} from './scripts/lib/sherpa-public-assets.mjs'
import { aliasPairsForBundle } from './src/lib/capability/channelViteAliases.generated.ts'
import { enabledBakedCapabilities } from './src/lib/capability/bakedCapabilities.ts'
import { renderHostBundleIdsJs } from './scripts/lib/extract-host-bundle-ids.mjs'
import {
  applyKernelModuleAlias,
  externalBundleAliasPairs,
  implementPairsForBundle,
  implementPairsForDev,
} from './packages/plugin-tools/channel-vite-aliases.mjs'
import { externalBridgeRoleAlias, extraBridgeRoleAlias, extraBridgeRolesForDev } from './packages/plugin-tools/bridge-roles.mjs'
import {
  commercialDevIndexPath,
  externalBundleFiles,
  isExternalBundleId,
  hostFacingPluginFile,
  resolveHostBundleFile,
  rewriteSiblingCheckoutImport,
} from './packages/plugin-tools/host-bundle-index.mjs'
import { buildRootOptions, extraRoots } from './packages/plugin-tools/plugin-roots.mjs'
import { loadBuildSurface } from './scripts/lib/channel-surface.mjs'
import { communityBoundary, communityEnv } from './scripts/lib/community-build.mjs'
import { bakeChannelCloud } from './scripts/lib/channel-cloud.mjs'

const rootDir = path.dirname(fileURLToPath(import.meta.url))

const SHIPPING_HOST_BUNDLES: Record<string, { host: string; registrars: string }> = {
  'full-cn': {
    host: 'src/lib/capability/hostPlugins.bundle-full-cn.generated.ts',
    registrars: 'src/lib/capability/registrars.bundle-full-cn.generated.ts',
  },
  'full-intl': {
    host: 'src/lib/capability/hostPlugins.bundle-full-intl.generated.ts',
    registrars: 'src/lib/capability/registrars.bundle-full-intl.generated.ts',
  },
  'full-oss': {
    host: 'src/lib/capability/hostPlugins.bundle-full-oss.generated.ts',
    registrars: 'src/lib/capability/registrars.bundle-full-oss.generated.ts',
  },
  'full-oss-x': {
    host: 'src/lib/capability/hostPlugins.bundle-full-oss-x.generated.ts',
    registrars: 'src/lib/capability/registrars.bundle-full-oss-x.generated.ts',
  },
  'store-cn': {
    host: 'src/lib/capability/hostPlugins.bundle-store-cn.generated.ts',
    registrars: 'src/lib/capability/registrars.bundle-store-cn.generated.ts',
  },
  'store-intl': {
    host: 'src/lib/capability/hostPlugins.bundle-store-intl.generated.ts',
    registrars: 'src/lib/capability/registrars.bundle-store-intl.generated.ts',
  },
  'player-cn': {
    host: 'src/lib/capability/hostPlugins.bundle-player-cn.generated.ts',
    registrars: 'src/lib/capability/registrars.bundle-player-cn.generated.ts',
  },
  'player-intl': {
    host: 'src/lib/capability/hostPlugins.bundle-player-intl.generated.ts',
    registrars: 'src/lib/capability/registrars.bundle-player-intl.generated.ts',
  },
  'player-oss-x': {
    host: 'src/lib/capability/hostPlugins.bundle-player-oss-x.generated.ts',
    registrars: 'src/lib/capability/registrars.bundle-player-oss-x.generated.ts',
  },
  'ios-cn': {
    host: 'src/lib/capability/hostPlugins.bundle-ios-cn.generated.ts',
    registrars: 'src/lib/capability/registrars.bundle-ios-cn.generated.ts',
  },
  'ios-intl': {
    host: 'src/lib/capability/hostPlugins.bundle-ios-intl.generated.ts',
    registrars: 'src/lib/capability/registrars.bundle-ios-intl.generated.ts',
  },
  'ios-oss-x': {
    host: 'src/lib/capability/hostPlugins.bundle-ios-oss-x.generated.ts',
    registrars: 'src/lib/capability/registrars.bundle-ios-oss-x.generated.ts',
  },
  'macos-cn': {
    host: 'src/lib/capability/hostPlugins.bundle-macos-cn.generated.ts',
    registrars: 'src/lib/capability/registrars.bundle-macos-cn.generated.ts',
  },
  'macos-intl': {
    host: 'src/lib/capability/hostPlugins.bundle-macos-intl.generated.ts',
    registrars: 'src/lib/capability/registrars.bundle-macos-intl.generated.ts',
  },
  'macos-oss-x': {
    host: 'src/lib/capability/hostPlugins.bundle-macos-oss-x.generated.ts',
    registrars: 'src/lib/capability/registrars.bundle-macos-oss-x.generated.ts',
  },
  'web-cn': {
    host: 'src/lib/capability/hostPlugins.bundle-web-cn.generated.ts',
    registrars: 'src/lib/capability/registrars.bundle-web-cn.generated.ts',
  },
  'web-intl': {
    host: 'src/lib/capability/hostPlugins.bundle-web-intl.generated.ts',
    registrars: 'src/lib/capability/registrars.bundle-web-intl.generated.ts',
  },
  kernel: {
    host: 'src/lib/capability/hostPlugins.bundle-kernel.generated.ts',
    registrars: 'src/lib/capability/registrars.bundle-kernel.generated.ts',
  },
}

function pluginCapabilityRowsBundle(hostRel: string): string {
  return hostRel.replace('hostPlugins.bundle-', 'modules/pluginCapabilityRows.bundle-')
}

function pluginRouteRowsBundle(hostRel: string): string {
  return hostRel.replace('hostPlugins.bundle-', 'pluginRouteRows.bundle-')
}

type HostBundleFiles = {
  host: string
  hostFile: string
  registrars: string
  capabilityRows: string
  routeRows: string
}

/**
 * Shipping ids come from the closed table. Any other id is an external channel, whose four
 * generated files sit beside its root. Paths may be absolute; path.resolve keeps them.
 */
function shippingHostBundle(command: string, bundleId: string, assemblyRoot?: string | null): HostBundleFiles | null {
  if (command !== 'build') return null
  if (process.env.VITE_KERNEL_BOOT === '1') {
    const entry = SHIPPING_HOST_BUNDLES.kernel
    return {
      ...entry,
      hostFile: resolveHostBundleFile(rootDir, entry.host, assemblyRoot),
      capabilityRows: pluginCapabilityRowsBundle(entry.host),
      routeRows: pluginRouteRowsBundle(entry.host),
    }
  }
  if (!bundleId) return null
  const entry = SHIPPING_HOST_BUNDLES[bundleId]
  if (entry) {
    return {
      ...entry,
      hostFile: resolveHostBundleFile(rootDir, entry.host, assemblyRoot),
      capabilityRows: pluginCapabilityRowsBundle(entry.host),
      routeRows: pluginRouteRowsBundle(entry.host),
    }
  }
  const external = externalBundleFiles(bundleId, buildRootOptions(rootDir, assemblyRoot))
  if (!external) throw new Error(`no host bundle for ${bundleId}`)
  for (const file of [external.host, external.registrars, external.capabilityRows, external.routeRows]) {
    if (!fs.existsSync(file)) {
      throw new Error(`missing ${file}; run node packages/plugin-tools/write-generated.mjs`)
    }
  }
  return {
    host: external.host,
    hostFile: external.host,
    registrars: external.registrars,
    capabilityRows: external.capabilityRows,
    routeRows: external.routeRows,
  }
}

/** Absent pairs for a bundle: a shipping bundle reads the committed table, an external channel derives it. */
function absentPairsForBundle(bundleId: string, assemblyRoot?: string | null): readonly (readonly [string, string])[] {
  return isExternalBundleId(bundleId, buildRootOptions(rootDir, assemblyRoot))
    ? externalBundleAliasPairs(bundleId, rootDir, assemblyRoot)
    : aliasPairsForBundle(bundleId)
}

function kernelBootImportGuard(): Plugin {
  const channelRoot = `${path.resolve(rootDir, 'plugins')}${path.sep}`
  const commercialRoot = `${path.resolve(rootDir, 'src/lib/capability/commercial-host-units')}${path.sep}`
  return {
    name: 'kernel-boot-import-guard',
    moduleParsed(info) {
      const id = info.id.split('?')[0]
      if (id.startsWith(channelRoot) || id.startsWith(commercialRoot)) {
        this.error(`kernel boot included ${path.relative(rootDir, id)}`)
      }
    },
  }
}

function aliasBase(id: string): string {
  return path.basename(id.split('?')[0]).replace(/\.(tsx|ts|jsx|js|mjs|cjs)$/, '')
}

function siblingCheckoutPlugin(): Plugin {
  return {
    name: 'sibling-checkout',
    enforce: 'pre',
    resolveId(source) {
      return rewriteSiblingCheckoutImport(rootDir, source)
    },
  }
}

/**
 * Kernel module swaps are keyed by absolute path. Vite may hand back either the
 * openRoot path or the realpath through `sepzok-plugins/src`; try both.
 */
function swapTargetForResolvedId(swaps: Map<string, string>, resolvedId: string): string | null {
  const bare = resolvedId.split('?')[0]
  const direct = swaps.get(bare)
  if (direct) return direct
  try {
    return swaps.get(fs.realpathSync(bare)) ?? null
  } catch {
    return null
  }
}

function hostFacingPluginImports(swaps: Map<string, string>): Plugin {
  return {
    name: 'host-facing-plugin-imports',
    enforce: 'pre',
    async resolveId(source, importer, options) {
      if (!importer || source.startsWith('\0') || path.isAbsolute(source)) return null
      const bareImporter = importer.split('?')[0]
      const faced = hostFacingPluginFile(rootDir, bareImporter)
      if (faced === bareImporter) return null
      const resolved = await this.resolve(source.split('?')[0], faced, { ...options, skipSelf: true })
      if (!resolved || resolved.external) return null
      const swapped = swapTargetForResolvedId(swaps, resolved.id)
      const id = swapped ?? resolved.id
      const query = source.includes('?') ? `?${source.split('?').slice(1).join('?')}` : ''
      return query && !id.includes('?') ? `${id}${query}` : id
    },
  }
}

function resolvedPathAlias(swaps: Map<string, string>): Plugin {
  const names = new Set([...swaps.keys()].map((id) => aliasBase(id)))
  return {
    name: 'resolved-path-alias',
    enforce: 'pre',
    async resolveId(source, importer, options) {
      if (!importer) return null
      if (!names.has(aliasBase(source))) return null
      // Face realpathed plugin importers back onto openRoot/plugins before resolve,
      // then apply kernel swaps (implement/absent). Otherwise host-facing resolves
      // the relative import to the kernel file and this swap never runs.
      const bareImporter = importer.split('?')[0]
      const faced = hostFacingPluginFile(rootDir, bareImporter)
      const resolved = await this.resolve(source.split('?')[0], faced, {
        ...options,
        skipSelf: true,
      })
      if (!resolved || resolved.external) return null
      return swapTargetForResolvedId(swaps, resolved.id)
    },
  }
}

function shippingPathSwaps(
  hostBundle: HostBundleFiles,
  bundleId: string,
  assemblyRoot?: string | null,
): Map<string, string> {
  const swaps = new Map<string, string>([
    [
      path.resolve(rootDir, 'src/lib/capability/hostPlugins.assembled.ts'),
      hostBundle.hostFile,
    ],
    [
      path.resolve(rootDir, 'src/lib/capability/registrars.assembled.ts'),
      path.resolve(rootDir, hostBundle.registrars),
    ],
    [
      path.resolve(rootDir, 'src/lib/capability/modules/pluginCapabilityRows.assembled.ts'),
      path.resolve(rootDir, hostBundle.capabilityRows),
    ],
    [
      path.resolve(rootDir, 'src/lib/capability/pluginRouteRows.assembled.ts'),
      path.resolve(rootDir, hostBundle.routeRows),
    ],
  ])
  for (const [real, absent] of Object.entries(
    absentEngineAliases(hostBundle.registrars, bundleId, assemblyRoot),
  )) {
    swaps.set(real, absent)
  }
  if (process.env.VITE_KERNEL_BOOT === '1') {
    swaps.set(
      path.resolve(rootDir, 'src/lib/llm/presets.generated.ts'),
      path.resolve(rootDir, 'src/lib/llm/presets.kernel.ts'),
    )
    swaps.set(
      path.resolve(rootDir, 'src/lib/llm/protocolWires.generated.ts'),
      path.resolve(rootDir, 'src/lib/llm/protocolWires.kernel.ts'),
    )
  }
  return swaps
}

const ABSENT_ENGINE_MODULES: Array<[string, string, string]> = [
  ['registerLlmOnDeviceLlamacpp', 'src/lib/llm/ondevice/infer.ts', 'src/lib/llm/ondevice/inferAbsent.ts'],
  [
    'registerSpeechOnDevicePlugins',
    'plugins/ondevice-engine-sherpa/web/ondevice/infer.ts',
    'src/lib/speech/ondevice/inferAbsent.ts',
  ],
  ['registerImageOnDevicePlugins', 'src/lib/image/ondevice/infer.ts', 'src/lib/image/ondevice/inferAbsent.ts'],
  ['registerOcrOnDevicePlugins', 'src/lib/ocr/ondevice/infer.ts', 'src/lib/ocr/ondevice/inferAbsent.ts'],
  ['registerDetectOnDevicePlugins', 'src/lib/detect/ondevice/infer.ts', 'src/lib/detect/ondevice/inferAbsent.ts'],
  ['registerLlmOnDeviceLlamacpp', 'src/lib/llm/ondevice/catalog.generated.ts', 'src/lib/llm/ondevice/catalog.generated.absent.ts'],
  ['registerLlmOnDeviceLlamacpp', 'src/lib/llm/ondevice/nativeEnginePacks.generated.ts', 'src/lib/llm/ondevice/nativeEnginePacks.generated.absent.ts'],
  ['registerImageOnDevicePlugins', 'src/lib/image/ondevice/catalog.generated.ts', 'src/lib/image/ondevice/catalog.generated.absent.ts'],
  [
    'registerSpeechOnDevicePlugins',
    'plugins/ondevice-engine-sherpa/web/ondevice/packRows.ts',
    'plugins/ondevice-engine-sherpa/web/ondevice/packRows.absent.ts',
  ],
  [
    'registerSpeechOnDevicePlugins',
    'plugins/ondevice-engine-sherpa/web/engineManifest.ts',
    'plugins/ondevice-engine-sherpa/web/engineManifest.absent.ts',
  ],
  ['registerSpeechOnDevicePlugins', 'src/lib/speech/ondevice/packs.generated.ts', 'src/lib/speech/ondevice/packs.generated.absent.ts'],
  ['registerOcrOnDevicePlugins', 'src/lib/ocr/ondevice/packs.generated.ts', 'src/lib/ocr/ondevice/packs.generated.absent.ts'],
  ['registerDetectOnDevicePlugins', 'src/lib/detect/ondevice/packs.generated.ts', 'src/lib/detect/ondevice/packs.generated.absent.ts'],
]

function absentEngineAliases(registrarsRel: string, bundleId: string, assemblyRoot?: string | null): Record<string, string> {
  const text = fs.readFileSync(path.resolve(rootDir, registrarsRel), 'utf8')
  const alias: Record<string, string> = {}
  for (const [needle, real, absent] of ABSENT_ENGINE_MODULES) {
    if (text.includes(needle)) continue
    // Engine rows may point at plugins/...; only dual-key src/ modules.
    if (real.startsWith('src/')) {
      applyKernelModuleAlias(alias, rootDir, real, path.resolve(rootDir, absent))
    } else {
      alias[path.resolve(rootDir, real)] = path.resolve(rootDir, absent)
    }
  }
  aliasWhenNone(alias, text, [
    'registerLlmOnDeviceLlamacpp',
    'registerLayaOnDevicePlugins',
    'registerSpeechOnDevicePlugins',
  ], 'src/lib/ondevice/desktopHost.ts', 'src/lib/ondevice/desktopHostAbsent.ts')
  aliasWhenNone(alias, text, [
    'registerLlmOnDeviceLlamacpp',
    'registerSpeechOnDevicePlugins',
    'registerImageOnDevicePlugins',
  ], 'src/lib/ondevice/memory.ts', 'src/lib/ondevice/memoryAbsent.ts')
  aliasWhenNone(alias, text, [
    'registerLlmOnDeviceLlamacpp',
    'registerImageOnDevicePlugins',
    'registerOcrOnDevicePlugins',
  ], 'src/lib/llm/ondevice/hosted.ts', 'src/lib/llm/ondevice/hostedAbsent.ts')
  aliasWhenNone(alias, text, [
    'registerImageOnDevicePlugins',
  ], 'src/lib/image/ondevice/hosted.ts', 'src/lib/image/ondevice/hostedAbsent.ts')
  aliasWhenNone(alias, text, [
    'registerSpeechOnDevicePlugins',
  ], 'plugins/ondevice-engine-sherpa/web/ondevice/hosted.ts', 'src/lib/speech/ondevice/hostedAbsent.ts')
  aliasWhenNone(alias, text, [
    'registerDetectOnDevicePlugins',
  ], 'src/lib/detect/ondevice/hosted.ts', 'src/lib/detect/ondevice/hostedAbsent.ts')
  aliasWhenNone(alias, text, [
    'registerOcrOnDevicePlugins',
  ], 'src/lib/ocr/ondevice/hosted.ts', 'src/lib/ocr/ondevice/hostedAbsent.ts')
  aliasWhenNone(alias, text, [
    'registerOcrOnDevicePlugins',
  ], 'src/lib/ocr/ondevice/engine.ts', 'src/lib/ocr/ondevice/engineAbsent.ts')
  for (const [real, absent] of absentPairsForBundle(bundleId, assemblyRoot)) {
    applyKernelModuleAlias(alias, rootDir, real, path.resolve(rootDir, absent))
  }
  for (const [real, target] of implementPairsForBundle(bundleId, rootDir, assemblyRoot)) {
    applyKernelModuleAlias(alias, rootDir, real, target)
  }
  const external = isExternalBundleId(bundleId, buildRootOptions(rootDir, assemblyRoot))
  for (const [real, target] of external ? externalBridgeRoleAlias(bundleId, rootDir, assemblyRoot) : extraBridgeRoleAlias(bundleId, rootDir, assemblyRoot)) {
    if (real.startsWith('src/')) {
      applyKernelModuleAlias(alias, rootDir, real, target)
    } else {
      alias[path.resolve(rootDir, real)] = target
    }
  }
  return alias
}

function aliasWhenNone(
  alias: Record<string, string>,
  text: string,
  needles: string[],
  real: string,
  absent: string,
): void {
  if (needles.some((needle) => text.includes(needle))) return
  if (real.startsWith('src/')) {
    applyKernelModuleAlias(alias, rootDir, real, path.resolve(rootDir, absent))
  } else {
    alias[path.resolve(rootDir, real)] = path.resolve(rootDir, absent)
  }
}

function resolveDrawRoot(): string {
  const vendored = path.resolve(rootDir, 'vendor/sepzok-draw')
  if (!fs.existsSync(path.join(vendored, 'src/shell/index.ts'))) {
    throw new Error(
      'sepzok-draw source missing: vendor/sepzok-draw. This directory is tracked in-repo until the remote submodule is attached.',
    )
  }
  assertSiblingNotAClone(
    path.resolve(rootDir, '../sepzok-draw'),
    vendored,
    'sepzok-draw',
  )
  return vendored
}

/** Local checkout only. The public tree does not track this directory. */
function resolveVoxelRoot(): string | null {
  const vendored = path.resolve(rootDir, 'vendor/sepzok-voxel')
  if (!fs.existsSync(path.join(vendored, 'src/shell/index.ts'))) return null
  assertSiblingNotAClone(
    path.resolve(rootDir, '../sepzok-voxel'),
    vendored,
    'sepzok-voxel',
  )
  return vendored
}
const cloudCommercial = path.resolve(
  rootDir,
  'src/lib/cloud/commercial/index.ts',
)

const COMMERCIAL_MODES = new Set([
  'commercial',
  'commercial-cn',
  'commercial-global',
])

function assertCommercialEnv(
  mode: string,
  baked: { cloudProvider: string },
) {
  const apiBase = process.env.VITE_CLOUD_API_BASE?.trim()
  if (!apiBase) {
    throw new Error(
      `${mode} 构建需要 VITE_CLOUD_API_BASE（唯一线上 API 根）。见随造云部署说明（内部作业）。`,
    )
  }
  if (baked.cloudProvider === 'cloudbase') {
    if (!process.env.VITE_CLOUD_TCB_ENV_ID?.trim()) {
      throw new Error(
        `${mode} 境内构建需要 VITE_CLOUD_TCB_ENV_ID（CloudBase 环境 ID）`,
      )
    }
    if (!process.env.VITE_CLOUD_TCB_PUBLISHABLE_KEY?.trim()) {
      throw new Error(
        `${mode} 境内构建需要 VITE_CLOUD_TCB_PUBLISHABLE_KEY（CloudBase Auth publishable key / accessKey）`,
      )
    }
    return
  }
  if (baked.cloudProvider === 'supabase') {
    if (!process.env.VITE_CLOUD_SUPABASE_URL?.trim()) {
      throw new Error(`${mode} 海外构建需要 VITE_CLOUD_SUPABASE_URL`)
    }
    if (!process.env.VITE_CLOUD_SUPABASE_ANON_KEY?.trim()) {
      throw new Error(`${mode} 海外构建需要 VITE_CLOUD_SUPABASE_ANON_KEY`)
    }
    return
  }
  throw new Error(`${mode} 构建的渠道没有官方账号服务（cloudProvider）`)
}

function officialCloudSwapPlugin(enabled: boolean): Plugin {
  return {
    name: 'commercial-api-module',
    enforce: 'pre',
    async resolveId(source, importer, options) {
      if (!enabled) return null
      const resolved = await this.resolve(source, importer, {
        ...options,
        skipSelf: true,
      })
      if (!resolved?.id) return null
      const normalized = resolved.id.split('?')[0].replace(/\\/g, '/')
      if (normalized.endsWith('/src/lib/cloud/stub.ts')) {
        return cloudCommercial
      }
      return null
    },
  }
}

export default defineConfig(async ({ command, mode }) => {
  const isAndroid =
    mode === 'android' || mode === 'android-player'
  const isPlayer = mode === 'android-player'
  const isIos = mode === 'ios'
  const isMacos = mode === 'macos'
  const isOssXWeb = mode === 'oss-x'
  const isNativeShell = isAndroid || isIos || isMacos
  const kernelBootEnv = process.env.VITE_KERNEL_BOOT === '1'
  const channelSurface = await loadBuildSurface({
    rootDir,
    mode,
    env: process.env,
    kernelBoot: kernelBootEnv,
  })
  const community = channelSurface.community === true
  const assemblyRoot = community ? null : undefined
  const cloudEnv = community ? communityEnv(process.env) : process.env
  const withCloudEnv = Boolean(cloudEnv.VITE_CLOUD_API_BASE?.trim())
  const isCommercial = !community && (COMMERCIAL_MODES.has(mode) ||
    ((isNativeShell || mode === 'development') && withCloudEnv))
  const bakedCloud = bakeChannelCloud(channelSurface.cloud, cloudEnv)
  const cloudRegion = bakedCloud.cloudRegion
  const cloudProvider = bakedCloud.cloudProvider

  if (isCommercial && !kernelBootEnv) {
    assertCommercialEnv(mode, bakedCloud)
  }

  // GB 45438 ContentProducer: shipping USCC-derived code unless env overrides.
  const aigcProviderCode = resolveAigcProviderCodeForBake(process.env)

  const preferOfficialCloud = resolvePreferOfficialCloudBake({
    env: cloudEnv.VITE_PREFER_OFFICIAL_CLOUD,
    isCommercial: isCommercial && !kernelBootEnv,
    defaultPriority:
      bakedCloud.preferOfficial === 'own' || bakedCloud.preferOfficial === 'cloud'
        ? bakedCloud.preferOfficial
        : undefined,
  })
  if (process.argv.includes('build')) {
    console.log(
      `打包默认：${preferOfficialCloud ? '官方云优先' : '自带 AI 优先'}（VITE_PREFER_OFFICIAL_CLOUD=${cloudEnv.VITE_PREFER_OFFICIAL_CLOUD?.trim() || 'unset'}）`,
    )
  }

  const hostModulesEnv = process.env.VITE_HOST_MODULES?.trim()
  const includeVendorModules =
    hostModulesEnv === '0' || hostModulesEnv === 'false'
      ? false
      : hostModulesEnv === '1' || hostModulesEnv === 'true'
        ? true
        : !(isAndroid || isIos || isMacos || COMMERCIAL_MODES.has(mode))
  const emptyHostModule = path.resolve(
    rootDir,
    'src/lib/vendor/host-module-empty.ts',
  )

  const drawRoot = resolveDrawRoot()
  const voxelRoot = resolveVoxelRoot()
  const kernelBoot = command === 'build' && kernelBootEnv
  const profileBundleId = kernelBoot ? 'kernel' : channelSurface.bundleId
  const hostKind = isPlayer
    ? 'player'
    : isAndroid
      ? profileBundleId.startsWith('store-')
        ? 'store'
        : 'full'
      : isIos
        ? 'ios'
        : isMacos
          ? 'macos'
          : COMMERCIAL_MODES.has(mode) || isOssXWeb
            ? 'web'
            : null
  if (
    !kernelBoot &&
    profileBundleId &&
    hostKind &&
    !isExternalBundleId(profileBundleId, buildRootOptions(rootDir, assemblyRoot)) &&
    !profileBundleId.startsWith(`${hostKind}-`)
  ) {
    throw new Error(
      `${mode} 构建不能使用渠道 ${channelSurface.config.channelId}（宿主包 ${profileBundleId}）`,
    )
  }
  const bundleId = profileBundleId
  const hostBundle = shippingHostBundle(command, bundleId, assemblyRoot)
  // Shipping builds follow the channel alias table. Dev server still uses
  // VITE_HOST_MODULES. Unfinished modules have no channel plugin, so a
  // shipping build never includes them.
  const voxelBundled = voxelRoot != null && (hostBundle ? false : includeVendorModules)
  const drawBundled = hostBundle
    ? !absentPairsForBundle(bundleId, assemblyRoot).some(([real]) => real === 'src/views/drawEntry.ts')
    : includeVendorModules
  const pathSwaps = hostBundle
    ? shippingPathSwaps(hostBundle, bundleId, assemblyRoot)
    : new Map<string, string>()
  const devIndex = hostBundle || community ? null : commercialDevIndexPath(rootDir)
  const extra = extraRoots(buildRootOptions(rootDir, assemblyRoot))
  if (devIndex) {
    pathSwaps.set(
      path.resolve(rootDir, 'src/lib/capability/hostPlugins.assembled.ts'),
      devIndex,
    )
  }
  if (!hostBundle && !community) {
    for (const [real, target] of implementPairsForDev(rootDir)) {
      applyKernelModuleAlias(pathSwaps, rootDir, real, target)
    }
    for (const [real, target] of extraBridgeRolesForDev(rootDir)) {
      if (real.startsWith('src/')) {
        applyKernelModuleAlias(pathSwaps, rootDir, real, target)
      } else {
        pathSwaps.set(path.resolve(rootDir, real), target)
      }
    }
  }
  const unavailableScreen = path.resolve(rootDir, 'src/views/HostModuleUnavailable.tsx')
  if (!hostBundle && !includeVendorModules) {
    pathSwaps.set(path.resolve(rootDir, 'src/views/drawEntry.ts'), unavailableScreen)
  }
  if (!voxelBundled) {
    pathSwaps.set(path.resolve(rootDir, 'src/views/voxelEntry.ts'), unavailableScreen)
  }

  const assembledHostIdsPath = path.resolve(
    rootDir,
    'src/lib/capability/hostPluginBundleIds.assembled.ts',
  )
  const activeHostIndexPath =
    pathSwaps.get(path.resolve(rootDir, 'src/lib/capability/hostPlugins.assembled.ts')) ?? null
  const hostBundleIdsSwapPlugin: Plugin | null = activeHostIndexPath
    ? {
        name: 'sepzok-host-bundle-ids',
        enforce: 'pre',
        load(id) {
          if (path.resolve(id) !== assembledHostIdsPath) return null
          return renderHostBundleIdsJs(fs.readFileSync(activeHostIndexPath, 'utf8'), activeHostIndexPath)
        },
      }
    : null

  return {
    plugins: [
      ...(community ? [communityBoundary(rootDir, [
        ...(process.env.SEPZOK_ASSEMBLY_ROOT?.trim() ? [process.env.SEPZOK_ASSEMBLY_ROOT.trim()] : []),
      ]) as Plugin] : []),
      // Path swaps before host-facing: both rewrite realpathed plugin importers;
      // host-facing must not seal a kernel id before the implement/absent swap.
      ...(pathSwaps.size > 0 ? [resolvedPathAlias(pathSwaps)] : []),
      hostFacingPluginImports(pathSwaps),
      siblingCheckoutPlugin(),
      illustratedHelpVitePlugin({
        rootDir,
        enabled: surfaceShipsIllustratedHelp(channelSurface.capabilities),
      }),
      ...(command === 'build'
        ? [
            sherpaPublicVitePlugin({
              rootDir,
              enabled: surfaceShipsSherpaPublic(channelSurface.capabilities),
              channelId: channelSurface.config.channelId || '',
            }),
          ]
        : []),
      ...(hostBundleIdsSwapPlugin ? [hostBundleIdsSwapPlugin] : []),
      ...(kernelBoot ? [kernelBootImportGuard()] : []),
      nearbyPickPlugin(),
      displayLanDevPlugin(),
      lanRoomDevPlugin(),
      gatewayDevPlugin(),
      sepzokDataPlugin(),
      sepzokReplicaPlugin(),
      dshDesktopPlugin(),
      sepzokSaasPlugin(),
      packApkDesktopPlugin(),
      ...(community ? [] : [
        onDeviceDesktopPlugin(!isNativeShell),
        devSessionPlugin(withCloudEnv && !isNativeShell),
        devLlmPlugin(),
      ]),
      officialCloudSwapPlugin(isCommercial),
      react(),
      VitePWA({
        // Native WebView does not use a PWA SW. Generating one in android/ios
        // mode can fail closeBundle (ENOENT dist/sw.js) and block APK CI.
        disable: isNativeShell,
        selfDestroying: isNativeShell,
        registerType: 'autoUpdate',
        includeAssets: ['favicon.svg', 'icons/*.png', 'packages/**/*.json'],
        manifest: isNativeShell
          ? false
          : {
              name: '随造 — 本地 AI 轻应用',
              short_name: '随造',
              description: '用自然语言在本地生成并运行轻应用',
              theme_color: '#0b1210',
              background_color: '#0b1210',
              display: 'standalone',
              orientation: 'any',
              start_url: '/',
              lang: 'zh-CN',
              icons: [
                {
                  src: '/icons/icon-192.png',
                  sizes: '192x192',
                  type: 'image/png',
                },
                {
                  src: '/icons/icon-512.png',
                  sizes: '512x512',
                  type: 'image/png',
                },
              ],
            },
        workbox: {
          globPatterns: ['**/*.{js,css,html,ico,png,svg,woff2,json}'],
          // The experimental web build keeps the full host index. Its main
          // chunk is over Workbox's default 2 MiB precache limit.
          ...(isOssXWeb
            ? { maximumFileSizeToCacheInBytes: 3 * 1024 * 1024 }
            : {}),
          navigateFallback: '/index.html',
          navigateFallbackDenylist: [
            /^\/packages\//,
            /^\/__sepzok(?:_|\/)/,
            /^\/__zaoget(?:_|\/)/,
            /^\/__pocket(?:_|\/)/,
          ],
        },
        devOptions: {
          enabled: !isNativeShell,
          suppressWarnings: true,
        },
      }),
      playerPublisherCopyPlugin(isPlayer),
    ],
    // SSR loads the sibling speech plugin. Resolve its CommonJS decoder from the host.
    ssr: { external: ['seek-bzip'] },
    resolve: {
      alias: {
        'sepzok-plugin-api': path.resolve(rootDir, 'packages/plugin-api/src/index.ts'),
        ...(drawBundled
          ? {
              'sepzok-draw/shell': path.resolve(drawRoot, 'src/shell/index.ts'),
              'sepzok-draw/core': path.resolve(drawRoot, 'src/core/index.ts'),
              'sepzok-draw/styles': path.resolve(drawRoot, 'src/styles/app.css'),
            }
          : {
              'sepzok-draw/shell': emptyHostModule,
              'sepzok-draw/core': emptyHostModule,
              'sepzok-draw/styles': emptyHostModule,
            }),
        ...(voxelRoot && voxelBundled
          ? {
              'sepzok-voxel/shell': path.resolve(voxelRoot, 'src/shell/index.ts'),
              'sepzok-voxel/core': path.resolve(voxelRoot, 'src/engine/index.ts'),
              'sepzok-voxel/world': path.resolve(voxelRoot, 'src/world/index.ts'),
              'sepzok-voxel/agent': path.resolve(voxelRoot, 'src/agent/index.ts'),
              'sepzok-voxel/styles': path.resolve(voxelRoot, 'src/shell/styles.css'),
            }
          : {
              'sepzok-voxel/shell': emptyHostModule,
              'sepzok-voxel/core': emptyHostModule,
              'sepzok-voxel/world': emptyHostModule,
              'sepzok-voxel/agent': emptyHostModule,
              'sepzok-voxel/styles': emptyHostModule,
            }),
      },
      dedupe: ['react', 'react-dom', 'three', 'seek-bzip'],
    },
    server: {
      fs: {
        allow: [
        rootDir,
        ...(devIndex
          ? [path.resolve(devIndex, '../../..')]
          : []),
        ...extra.map((row) => row.path),
        ...(drawBundled ? [drawRoot] : []),
        ...(voxelRoot && voxelBundled ? [voxelRoot] : []),
      ],
      },
    },
    define: {
      __COMMUNITY_STATIC_WEB__: command === 'build' && channelSurface.config.channelId === 'web-oss-x',
      __POCKET_CLOUD_BUILD__: JSON.stringify(isCommercial),
      __PREFER_OFFICIAL_CLOUD__: JSON.stringify(preferOfficialCloud),
      'import.meta.env.VITE_PREFER_OFFICIAL_CLOUD': JSON.stringify(
        preferOfficialCloud ? '1' : '0',
      ),
      'import.meta.env.VITE_HOST_MODULES': JSON.stringify(
        drawBundled || voxelBundled ? '1' : '0',
      ),
      'import.meta.env.VITE_CLOUD_REGION': JSON.stringify(cloudRegion),
      'import.meta.env.VITE_CLOUD_PROVIDER': JSON.stringify(cloudProvider),
      // Explicit inject so CI/shell env is the single source (not only .env files).
      'import.meta.env.VITE_CLOUD_API_BASE': JSON.stringify(
        cloudEnv.VITE_CLOUD_API_BASE?.trim() || '',
      ),
      'import.meta.env.VITE_CLOUD_TCB_ENV_ID': JSON.stringify(
        cloudEnv.VITE_CLOUD_TCB_ENV_ID?.trim() || '',
      ),
      'import.meta.env.VITE_CLOUD_TCB_PUBLISHABLE_KEY': JSON.stringify(
        cloudEnv.VITE_CLOUD_TCB_PUBLISHABLE_KEY?.trim() || '',
      ),
      'import.meta.env.VITE_DIAGNOSTICS_FEEDBACK_URL': JSON.stringify(
        (
          cloudEnv.VITE_DIAGNOSTICS_FEEDBACK_URL?.trim() ||
          (cloudEnv.VITE_CLOUD_API_BASE?.trim()
            ? `${cloudEnv.VITE_CLOUD_API_BASE.trim().replace(/\/$/, '')}/v1/diagnostics/intake`
            : '')
        ),
      ),
      'import.meta.env.VITE_PLAYER': JSON.stringify(isPlayer ? '1' : ''),
      // Explicit inject so Android / commercial bakes always carry ContentProducer
      // without relying on a local .env (shipping constant; env may override).
      'import.meta.env.VITE_AIGC_PROVIDER_CODE': JSON.stringify(aigcProviderCode),
      // Bake only enabled capabilities; absent ids resolve to 'off' at query time.
      __CHANNEL_CAPABILITIES__: JSON.stringify(enabledBakedCapabilities(channelSurface.capabilities)),
      __PERSONAL_WEB__: JSON.stringify('personalWeb' in channelSurface.config && channelSurface.config.personalWeb === true),
      __CHANNEL_CONFIG__: JSON.stringify(channelSurface.config),
    },
  }
})
