import { isGatewayPaired } from '../gateway/client.ts'
import { canUseOnDeviceSpeechInfer, resolveSpeechGatewayPlan } from '../speech/speechBridge.generated.ts'
import { GATEWAY_FAILURE_CODES } from './errors.ts'
import { getFiber, setFiber } from './fiber.ts'

export function pocketSpeechFiberActive(): boolean {
  if (!isGatewayPaired()) return false
  const plan = resolveSpeechGatewayPlan()
  if (plan.kind === 'ondevice') {
    return canUseOnDeviceSpeechInfer()
  }
  if (plan.kind === 'hybrid') {
    const ondeviceOk =
      (plan.asr === 'ondevice' || plan.tts === 'ondevice') &&
      canUseOnDeviceSpeechInfer()
    const cloudOk =
      (plan.asr === 'cloud' || plan.tts === 'cloud') &&
      getFiber('sepzok-speech')?.state === 'active'
    return ondeviceOk || cloudOk
  }
  return getFiber('sepzok-speech')?.state === 'active'
}

export function noteConnectionOutcome(
  connectionId: string,
  ok: boolean,
  err?: unknown,
): void {
  if (!connectionId.trim()) return
  if (connectionId === 'sepzok-speech' && pocketSpeechFiberActive()) {
    const plan = resolveSpeechGatewayPlan()
    const code =
      plan.kind === 'ondevice'
        ? 'ondevice'
        : plan.kind === 'hybrid'
          ? 'hybrid'
          : 'ok'
    setFiber(connectionId, { state: 'active', code })
    return
  }
  if (ok) {
    setFiber(connectionId, { state: 'active', code: 'ok' })
    return
  }
  const message = err instanceof Error ? err.message : String(err ?? '')
  const retryable = /timeout|connect|fetch|ECONNREFUSED|429|5\d\d/i.test(message)
  setFiber(connectionId, {
    state: retryable ? 'degraded' : 'failed',
    code: retryable
      ? GATEWAY_FAILURE_CODES.connect_failed
      : GATEWAY_FAILURE_CODES.invoke_failed,
    reason: message,
    retryable,
  })
}
