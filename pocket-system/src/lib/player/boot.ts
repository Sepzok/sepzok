import { putApp } from '../db.ts'
import { packageToApp, parsePackage } from '../exportImport.ts'
import { parseInstallableLightAppPackage } from '../openApp/parse.ts'
import type { LastSession } from '../lastSession.ts'
import type { AppView, PocketApp } from '../../types.ts'
import { PLAYER_BUNDLED_APP_ID, PLAYER_BUNDLED_PATH } from './ids.ts'
import { isPlayerBuild } from './mode.ts'

const INLINE_SCRIPT_ID = 'pocket-player-inline'

function readInlineBundledRaw(): string | null {
  if (typeof document === 'undefined') return null
  const el = document.getElementById(INLINE_SCRIPT_ID)
  const raw = el?.textContent?.trim()
  return raw || null
}

function parsePlayerBundledRaw(raw: string): PocketApp {
  const pkg = parseInstallableLightAppPackage(raw, parsePackage)
  const app = packageToApp(pkg, false)
  app.id = PLAYER_BUNDLED_APP_ID
  return app
}

/** Sync parse from index.html inline boot (packed APK). */
export function resolveInitialPlayerApp(
  env: ImportMetaEnv = import.meta.env,
): PocketApp | null {
  if (!isPlayerBuild(env)) return null
  const raw = readInlineBundledRaw()
  if (!raw) return null
  try {
    return parsePlayerBundledRaw(raw)
  } catch {
    return null
  }
}

/** In-memory player app before IndexedDB write completes. */
export function peekPlayerBundledApp(): PocketApp | null {
  return resolveInitialPlayerApp()
}

export function playerBootNavigation(): {
  view: AppView
  session: LastSession
} {
  return {
    view: 'run',
    session: {
      view: 'run',
      appId: PLAYER_BUNDLED_APP_ID,
      presentation: 'standalone',
    },
  }
}

export async function loadPlayerBundledPackage(
  fetchImpl: typeof fetch = fetch,
): Promise<PocketApp> {
  const res = await fetchImpl(PLAYER_BUNDLED_PATH)
  if (!res.ok) {
    throw new Error(`player_bundled_missing:${res.status}`)
  }
  const raw = await res.text()
  const pkg = parseInstallableLightAppPackage(raw, parsePackage)
  const app = packageToApp(pkg, false)
  app.id = PLAYER_BUNDLED_APP_ID
  return app
}

export async function ensurePlayerBundledApp(
  fetchImpl: typeof fetch = fetch,
): Promise<PocketApp> {
  const inline = resolveInitialPlayerApp()
  if (inline) {
    await putApp(inline)
    return inline
  }
  const app = await loadPlayerBundledPackage(fetchImpl)
  await putApp(app)
  return app
}

export function resolvePlayerAwareBootNavigation(
  env: ImportMetaEnv = import.meta.env,
): { view: AppView; session: LastSession | null } | null {
  if (!isPlayerBuild(env)) return null
  return playerBootNavigation()
}
