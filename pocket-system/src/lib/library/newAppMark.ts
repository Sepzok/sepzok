/** Whether a user light app should show the launcher “never opened” dot. */

export type NewLightAppInput = {
  openCount?: number
  archivedAt?: number
  role?: string
  presetId?: string
}

function isArchived(app: Pick<NewLightAppInput, 'archivedAt'>): boolean {
  return typeof app.archivedAt === 'number' && app.archivedAt > 0
}

function isHomeSkinApp(app: Pick<NewLightAppInput, 'role' | 'presetId'>): boolean {
  return app.role === 'home' || Boolean(app.presetId?.startsWith('home-'))
}

export function isNewLightApp(app: NewLightAppInput): boolean {
  if (isArchived(app)) return false
  if (isHomeSkinApp(app)) return false
  return (app.openCount ?? 0) === 0
}