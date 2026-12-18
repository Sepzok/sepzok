import { useEffect, useMemo, useSyncExternalStore } from 'react'
import {
  attachNativePreviewProbe,
  getPreviewProbeVersion,
  listPreviewProbes,
  subscribePreviewProbes,
} from './previewProbe.ts'
import { studioAgentPreviewProbeSet } from '../studioAgentNative.ts'

/** Scripts of the registered probes, stable until the registry changes. */
export function usePreviewProbeScripts(enabled: boolean): readonly string[] | undefined {
  const version = useSyncExternalStore(
    subscribePreviewProbes,
    getPreviewProbeVersion,
    getPreviewProbeVersion,
  )
  return useMemo(() => {
    if (!enabled) return undefined
    const scripts = listPreviewProbes().map((row) => row.script)
    return scripts.length > 0 ? scripts : undefined
    // eslint-disable-next-line react-hooks/exhaustive-deps -- version tracks registry contents
  }, [enabled, version])
}

/**
 * Installed Android overlay preview: hand the registered scripts to the native
 * preview and bind its message channel. Runs before the overlay is shown so the
 * first document load already carries the scripts. A rejected install is reported
 * through `onError`.
 */
export function useNativePreviewProbes(
  enabled: boolean,
  onError?: (message: string) => void,
): void {
  const version = useSyncExternalStore(
    subscribePreviewProbes,
    getPreviewProbeVersion,
    getPreviewProbeVersion,
  )
  const probeCount = useMemo(
    () => (enabled ? listPreviewProbes().length : 0),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- version tracks registry contents
    [enabled, version],
  )
  useEffect(() => {
    if (!enabled) return
    try {
      studioAgentPreviewProbeSet(listPreviewProbes())
    } catch (error) {
      onError?.(error instanceof Error ? error.message : String(error))
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- version tracks registry contents
  }, [enabled, version])
  useEffect(() => {
    if (!enabled) return
    return () => {
      try {
        studioAgentPreviewProbeSet([])
      } catch {
        // The native bridge went away with the preview.
      }
    }
  }, [enabled])
  useEffect(() => {
    if (!enabled || probeCount === 0) return
    return attachNativePreviewProbe()
  }, [enabled, probeCount])
}
