/** Studio views must not name capability packages; use surfaceAllowance. */
export const STUDIO_NO_CAPABILITY_ID_ROOTS = [
  'src/views/StudioView.tsx',
  'src/components/BaseChatPage.tsx',
  'src/components/AgentCompanionChrome.tsx',
  'src/lib/studio/agentCompanion.ts',
]

/** Returns relative paths that illegally contain the capability id. */
export function findStudioCapabilityIdLeaks(entries, id = 'voxel') {
  const re = new RegExp(id, 'i')
  const leaks = []
  for (const { rel, text } of entries) {
    if (/\.test\.[cm]?[jt]sx?$/.test(rel)) continue
    const underStudioViews = rel.startsWith('src/views/studio/')
    if (!underStudioViews && !STUDIO_NO_CAPABILITY_ID_ROOTS.includes(rel)) {
      continue
    }
    if (!/\.(tsx?|css)$/.test(rel)) continue
    if (re.test(text)) leaks.push(rel)
  }
  return leaks
}
