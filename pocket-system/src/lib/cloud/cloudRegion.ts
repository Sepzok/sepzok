/** Declared build region. A missing or other value is an error, never a silent cn. */
export function cloudRegionFromDeclared(raw: string | null | undefined): 'cn' | 'global' {
  const region = raw?.trim() ?? ''
  if (region === 'cn' || region === 'global') return region
  throw new Error('VITE_CLOUD_REGION 未设置，必须是 cn 或 global')
}

export function getCloudRegion(): 'cn' | 'global' {
  const raw = import.meta.env?.VITE_CLOUD_REGION
  return cloudRegionFromDeclared(typeof raw === 'string' ? raw : undefined)
}
