import { existsSync, realpathSync } from 'node:fs'
import { isAbsolute, resolve, sep } from 'node:path'

// Vite also injects .env.local into import.meta.env. Keep unrelated plugin
// settings and user-configured model providers, never the hosted service.
function hostedSetting(key) {
  return key.startsWith('VITE_CLOUD_') || key === 'VITE_DIAGNOSTICS_FEEDBACK_URL' ||
    key === 'VITE_PREFER_OFFICIAL_CLOUD'
}

export function communityEnv(env) {
  return Object.fromEntries(Object.entries(env).filter(([key]) => !hostedSetting(key)))
}

export function communityBoundary(root, privateRoots) {
  const blocked = [
    resolve(root, 'src/lib/cloud/commercial'),
    resolve(root, 'src/lib/capability/commercial-host-units'),
    ...privateRoots,
  ].flatMap(dir => existsSync(dir) ? [resolve(dir), realpathSync(dir)] : [resolve(dir)])
  return {
    name: 'community-build-boundary',
    enforce: 'pre',
    configResolved(config) {
      const env = config.env
      for (const key of Object.keys(env)) if (hostedSetting(key)) delete env[key]
    },
    load(id) {
      const file = id.split('?')[0]
      if (!isAbsolute(file)) return
      if (blocked.some(dir => file === dir || file.startsWith(dir + sep))) {
        throw new Error(`Community build cannot load private module: ${file}`)
      }
    },
  }
}
