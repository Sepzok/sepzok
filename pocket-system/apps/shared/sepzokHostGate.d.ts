export const HOST_TASK_ID: string
export const HOST_TASK_SPACE_ID: string
export const HOST_DOWN_CODE: string
export const HOST_START_UNREACHABLE: string
export const HOST_START_FAILED: string

export function hostDownError(): Error & { code: string; name: string }
export function isHostDown(err: unknown): boolean
export function sessionDataBase(): string
export function probeSepzokHost(
  base: string,
  opts?: { fetchImpl?: typeof fetch; timeoutMs?: number },
): Promise<'up' | 'down'>
export function startSepzokHost(opts?: {
  fetchImpl?: typeof fetch
  dataBase?: string
}): Promise<void>
