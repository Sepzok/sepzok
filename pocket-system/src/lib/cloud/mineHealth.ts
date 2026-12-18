import { t } from '../i18n/runtime.ts'

export type MineHealth = {
  ok?: boolean
  role?: string
}

export function isMineHealth(data: MineHealth | null | undefined): boolean {
  return data?.ok === true && data.role === 'mine'
}

export async function fetchServiceHealth(
  apiBase: string,
): Promise<MineHealth> {
  const base = apiBase.trim().replace(/\/$/, '')
  if (!base) {
    throw new Error(t('settings.online.selfhost.needUrl'))
  }
  let res: Response
  try {
    res = await fetch(`${base}/health`)
  } catch {
    throw new Error(t('settings.online.selfhost.unreachable'))
  }
  let data: MineHealth = {}
  try {
    data = (await res.json()) as MineHealth
  } catch {
    throw new Error(t('settings.online.selfhost.needMine'))
  }
  if (!res.ok || !isMineHealth(data)) {
    throw new Error(t('settings.online.selfhost.needMine'))
  }
  return data
}
