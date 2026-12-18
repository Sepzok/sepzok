import {
  useState,
  useRef,
  useEffect,
} from 'react'
import { createStudioHostBridgeStubs } from '../../../components/PreviewFrame'
import type { AgentEffortTier } from '../../../lib/agent/effortTier'
import {
  pickStudioProbeTextFiles,
  pickStudioAppMeta,
  bindHostProbeStudioToolFailures,
  bindHostProbeStudioPlanFiles,
  bindHostProbeStudioAppMeta,
  unbindHostProbeStudioToolFailures,
  unbindHostProbeStudioPlanFiles,
  unbindHostProbeStudioAppMeta,
} from '../../../lib/hostProbe.ts'
import { rememberTypedCreateBrief } from '../../../lib/studio/createImTurns.ts'
import { keepCreateExecuteOnApp } from '../../../lib/studio/createPlan.ts'
import { stampPlanFilesOnApp } from '../../../lib/studio/planSync.ts'
import { collectStudioToolFailures } from '../../../lib/studio/studioToolFailures.ts'
import { appWorkbenchFeatures } from '../pieces/appFeatures.ts'

export function useStudioSessionChrome(studioBag: Record<string, any>) {
  const { appRef, liveCreatePlanRef, sessionActive, typedBriefRef, workbenchProp } = studioBag
  const [activeEffortTier, setActiveEffortTier] = useState<AgentEffortTier | null>(
    null,
  )
  const chatEndRef = useRef<HTMLDivElement>(null)
  const composerInputRef = useRef<HTMLTextAreaElement>(null)
  const pendingFocusAskRef = useRef(false)
  const modifyCardRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const onInput = (event: Event) => {
      const target = event.target
      if (!(target instanceof HTMLTextAreaElement)) return
      if (
        !target.closest(
          '.studio-session-host[data-park-mode="foreground"] .studio-create-sheet-foot',
        )
      ) {
        return
      }
      const text = target.value.trim()
      if (!text) return
      typedBriefRef.current = text
      rememberTypedCreateBrief(appRef.current.id, text)
    }
    document.addEventListener('input', onInput, true)
    return () => document.removeEventListener('input', onInput, true)
  }, [])
  /** React session may keep createPlan after appRef lost it; probe/confirm must match the pin. */

  useEffect(() => {
    // Parked sessions stay mounted. Only the foreground one may own the probe,
    // or a later parked render steals plans/1.md and tool failures.
    if (!sessionActive) return
    const withLivePlan = () =>
      keepCreateExecuteOnApp(appRef.current, {
        ...appRef.current,
        createPlan: liveCreatePlanRef.current,
      })
    const failuresFn = () =>
      collectStudioToolFailures(appRef.current.messages)
    const filesFn = () =>
      pickStudioProbeTextFiles(stampPlanFilesOnApp(withLivePlan()).files || {})
    const metaFn = () => pickStudioAppMeta(withLivePlan())
    bindHostProbeStudioToolFailures(failuresFn)
    bindHostProbeStudioPlanFiles(filesFn)
    bindHostProbeStudioAppMeta(metaFn)
    return () => {
      unbindHostProbeStudioToolFailures(failuresFn)
      unbindHostProbeStudioPlanFiles(filesFn)
      unbindHostProbeStudioAppMeta(metaFn)
    }
  }, [sessionActive])
  const features = workbenchProp ?? appWorkbenchFeatures('')
  const hostStubsRef = useRef(createStudioHostBridgeStubs())
  return {
    activeEffortTier,
    setActiveEffortTier,
    chatEndRef,
    composerInputRef,
    pendingFocusAskRef,
    modifyCardRef,
    features,
    hostStubsRef,
  }
}
