export const LIGHT_APP_INVOKE_CODES = [
  'bad_id',
  'not_found',
  'no_route',
  'not_granted',
  'bad_payload',
  'no_answer',
  'no_open',
  'not_installed',
] as const

export type LightAppInvokeCode = (typeof LIGHT_APP_INVOKE_CODES)[number]

export type LightAppInvokeErrorInit = {
  code: LightAppInvokeCode
  connectionId: string
  name: string
  message: string
  calleeAppId?: string
  calleeName?: string
}

export class LightAppInvokeError extends Error {
  readonly code: LightAppInvokeCode
  readonly connectionId: string
  readonly invokeName: string
  readonly calleeAppId?: string
  readonly calleeName?: string

  constructor(init: LightAppInvokeErrorInit) {
    super(init.message)
    this.name = 'LightAppInvokeError'
    this.code = init.code
    this.connectionId = init.connectionId
    this.invokeName = init.name
    this.calleeAppId = init.calleeAppId
    this.calleeName = init.calleeName
  }
}

export function isLightAppInvokeError(err: unknown): err is LightAppInvokeError {
  return err instanceof LightAppInvokeError
}

/**
 * Which app Studio should open. no_open / not_granted have no repair app;
 * not_installed is the callee being absent, which the caller's own code answers.
 */
export function lightAppInvokeFixAppId(input: {
  code: LightAppInvokeCode
  callerAppId: string
  calleeAppId?: string
}): string | null {
  if (
    input.code === 'no_open' ||
    input.code === 'not_granted' ||
    input.code === 'not_installed'
  ) {
    return null
  }
  if (input.code === 'no_route' && input.calleeAppId) return input.calleeAppId
  const caller = input.callerAppId.trim()
  return caller || null
}
