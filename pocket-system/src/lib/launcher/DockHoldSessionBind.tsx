import { useEffect, useRef } from 'react'
import { useT } from '../i18n/react'
import { useHostSpeechInput } from '../speech/speechBridge.generated.ts'
import { publishDockHoldHeard, readDockHoldHeard } from './dockHoldHeard.ts'
import {
  bindDockHoldSession,
  isDockHoldSessionOpen,
} from './dockHoldSession.ts'

/** Always mounted so hold-to-talk works on every page. */
export function DockHoldSessionBind() {
  const { voiceAvailable, recognizeWav } = useHostSpeechInput()
  const t = useT()
  const voiceRef = useRef(voiceAvailable)
  const recognizeRef = useRef(recognizeWav)
  const unavailableRef = useRef('')
  voiceRef.current = voiceAvailable
  recognizeRef.current = recognizeWav
  unavailableRef.current = t('voiceChat.hold.needVoice')

  useEffect(() => {
    bindDockHoldSession({
      voiceAvailable: () => voiceRef.current,
      recognize: (wav) => recognizeRef.current(wav),
      deliver: (text) => {
        const line = text.trim()
        if (!line) return
        publishDockHoldHeard({
          userText: line,
          assistantText: '',
          recognizing: false,
          active: true,
        })
        window.setTimeout(() => {
          if (isDockHoldSessionOpen()) return
          const cur = readDockHoldHeard()
          if (!cur.active || cur.userText !== line) return
          publishDockHoldHeard({
            userText: '',
            assistantText: '',
            recognizing: false,
            active: false,
          })
        }, 1600)
      },
      onUnavailable: () => {
        publishDockHoldHeard({
          userText: '',
          assistantText: unavailableRef.current,
          recognizing: false,
          active: true,
        })
        window.setTimeout(() => {
          if (isDockHoldSessionOpen()) return
          const cur = readDockHoldHeard()
          if (!cur.active) return
          publishDockHoldHeard({
            userText: '',
            assistantText: '',
            recognizing: false,
            active: false,
          })
        }, 1600)
      },
    })
    return () => bindDockHoldSession(null)
  }, [])

  return null
}
