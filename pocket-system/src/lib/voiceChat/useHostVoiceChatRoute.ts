import { useCallback, useEffect, useState } from 'react'
import { subscribePreferOfficialCloud } from '../cloud/preferOfficialCloud.ts'
import { usePointsGate } from '../cloud/usePointsGate.ts'
import { subscribeOnDeviceLlmNative } from '../llm/ondevice/infer.ts'
import { ONDEVICE_LLM_CHANGE_EVENT } from '../llm/ondevice/prefs.ts'
import {
  resolveHostVoiceChatRoute,
  type VoiceChatRoute,
} from './route.ts'

export function useHostVoiceChatRoute(): {
  route: VoiceChatRoute
  gate: ReturnType<typeof usePointsGate>
} {
  const gate = usePointsGate('chat')
  const [depsTick, setDepsTick] = useState(0)
  const bumpDeps = useCallback(() => setDepsTick((n) => n + 1), [])

  useEffect(() => {
    const unsubPrefer = subscribePreferOfficialCloud(bumpDeps)
    const unsubNative = subscribeOnDeviceLlmNative(() => bumpDeps())
    const onPref = () => bumpDeps()
    window.addEventListener(ONDEVICE_LLM_CHANGE_EVENT, onPref)
    return () => {
      unsubPrefer()
      unsubNative()
      window.removeEventListener(ONDEVICE_LLM_CHANGE_EVENT, onPref)
    }
  }, [bumpDeps])

  void depsTick
  const route = resolveHostVoiceChatRoute()
  return { route, gate }
}