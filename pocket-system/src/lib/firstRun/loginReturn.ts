/**
 * Where to land after a sign-in that reloads.
 * Login is a gate: leave the account form, do not stay on name / sign-out / delete.
 */
import type { AppView } from '../../types.ts'
import {
  captureLastSession,
  historyViewForSession,
  lastSessionHistoryExtras,
  persistLastSession,
  type LastSession,
} from '../lastSession.ts'
import { replacePocketView } from '../navHistory.ts'

import { finishStudioLogin } from './studioLogin.ts'

let pending: LastSession | null = null

export function rememberLoginReturn(input: {
  view: AppView
  appId?: string | null
  presentation?: 'workbench' | 'standalone' | null
}): void {
  pending = captureLastSession(input) ?? { view: 'scene' }
}

export function takeLoginReturn(): LastSession {
  finishStudioLogin()
  const next = pending
  pending = null
  return next ?? { view: 'settings' }
}

export function resetLoginReturn(): void {
  pending = null
}

export function applyAfterLoginDestination(session: LastSession): void {
  persistLastSession(
    {
      view: session.view,
      appId: session.appId ?? null,
      presentation: session.presentation ?? null,
    },
    { immediate: true },
  )
  const view = historyViewForSession(session.view)
  if (view === 'settings') {
    replacePocketView('settings', { settingsPage: 'root' })
    return
  }
  replacePocketView(view, lastSessionHistoryExtras(session))
}
