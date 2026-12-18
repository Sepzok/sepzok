import { useEffect, useMemo, useState } from 'react'
import {
  readFirstRunInvitation,
  type FirstRunInvitation,
} from '../lib/firstRun/invitation.ts'
import { FIRST_RUN_CHANGE_EVENT } from '../lib/firstRun/state.ts'
import { whenBootIdleReady } from '../lib/hostDockFirst.ts'
import { ONDEVICE_LLM_CHANGE_EVENT } from '../lib/llm/ondevice/prefs.ts'
import { SPEECH_IO_CHANGE_EVENT } from '../lib/speech/ioPrefs.ts'
import { SPEECH_ONDEVICE_CHANGE_EVENT } from '../lib/speech/speechBridge.generated.ts'

/** First-run invitation state lives here so App ticks do not recompute the whole tree. */
export function useFirstRunInvitation(opts: {
  hostChromeReady: boolean
  cloudSpeechReady: boolean
  view: string
}): FirstRunInvitation | null {
  const { hostChromeReady, cloudSpeechReady, view } = opts
  const [firstRunTick, setFirstRunTick] = useState(0)
  const [inviteLaneReady, setInviteLaneReady] = useState(false)

  useEffect(() => {
    const bump = () => setFirstRunTick((n) => n + 1)
    window.addEventListener(FIRST_RUN_CHANGE_EVENT, bump)
    window.addEventListener(SPEECH_IO_CHANGE_EVENT, bump)
    window.addEventListener(SPEECH_ONDEVICE_CHANGE_EVENT, bump)
    window.addEventListener(ONDEVICE_LLM_CHANGE_EVENT, bump)
    return () => {
      window.removeEventListener(FIRST_RUN_CHANGE_EVENT, bump)
      window.removeEventListener(SPEECH_IO_CHANGE_EVENT, bump)
      window.removeEventListener(SPEECH_ONDEVICE_CHANGE_EVENT, bump)
      window.removeEventListener(ONDEVICE_LLM_CHANGE_EVENT, bump)
    }
  }, [])

  useEffect(() => {
    if (!hostChromeReady) {
      setInviteLaneReady(false)
      return
    }
    let cancelled = false
    void whenBootIdleReady('invite_lane').then(() => {
      if (!cancelled) setInviteLaneReady(true)
    })
    return () => {
      cancelled = true
    }
  }, [hostChromeReady])

  return useMemo(() => {
    void firstRunTick
    if (!inviteLaneReady) return null
    if (view !== 'scene' && view !== 'home') return null
    if (!hostChromeReady) return null
    return readFirstRunInvitation({ cloudSpeechReady })
  }, [firstRunTick, hostChromeReady, inviteLaneReady, view, cloudSpeechReady])
}
