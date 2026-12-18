import { useEffect, useRef } from 'react'
import {
  notifyUnsavedDraftChanged,
  registerUnsavedDraft,
} from '../lib/settings/unsavedLeave.ts'

type Options = {
  id: string
  /** Register with the leave guard only while this draft is editable. */
  enabled: boolean
  dirty: boolean
  save: () => boolean
}

/**
 * Keeps one connection draft visible to the settings leave guard. Dirty
 * state lives in a ref so the guard reads the latest value even between renders.
 */
export function useUnsavedConnectionDraft(opts: Options): { markClean: () => void } {
  const latest = useRef(opts)
  latest.current = opts
  const dirtyRef = useRef(opts.dirty)
  dirtyRef.current = opts.dirty

  useEffect(() => {
    notifyUnsavedDraftChanged()
  }, [opts.dirty])

  useEffect(() => {
    if (!opts.enabled) return
    return registerUnsavedDraft({
      id: opts.id,
      isDirty: () => dirtyRef.current,
      save: () => latest.current.save(),
    })
  }, [opts.enabled, opts.id])

  return {
    markClean: () => {
      dirtyRef.current = false
      notifyUnsavedDraftChanged()
    },
  }
}
