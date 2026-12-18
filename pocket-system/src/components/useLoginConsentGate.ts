import { useCallback, useEffect, useRef, useState } from 'react'
import { cueLegalConsentRow, LoginConsentGate } from './loginConsentGate'

export function useLoginConsentGate(accepted: boolean) {
  const gateRef = useRef<LoginConsentGate | null>(null)
  if (!gateRef.current) gateRef.current = new LoginConsentGate(accepted)
  const gate = gateRef.current
  gate.setAccepted(accepted)

  const rowRef = useRef<HTMLDivElement>(null)
  const highlightedRef = useRef(false)
  const [phase, setPhase] = useState<'idle' | 'prompt'>('idle')
  const [highlighted, setHighlighted] = useState(false)

  useEffect(() => {
    if (!accepted) return
    highlightedRef.current = false
    setHighlighted(false)
  }, [accepted])

  const request = useCallback((action: () => void, required: boolean) => {
    const result = gate.request(action, required)
    if (result === 'prompted') {
      const reduce =
        typeof window !== 'undefined' &&
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches
      cueLegalConsentRow(rowRef.current, reduce, highlightedRef.current)
      highlightedRef.current = true
      setHighlighted(true)
    }
    setPhase(gate.phase)
  }, [gate])

  const cancel = useCallback(() => {
    gate.cancel()
    setPhase('idle')
  }, [gate])

  const agree = useCallback((persist: (accepted: true) => void) => {
    gate.agree(persist)
    setPhase('idle')
  }, [gate])

  return { phase, highlighted, rowRef, request, cancel, agree }
}
