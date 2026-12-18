import { useLayoutEffect } from 'react'
import {
  resetCreatePreviewModeOnAppChange,
} from '../../../lib/studio/createPreviewStack.ts'
import { resetCreateLookOnAppChange } from '../../../lib/studio/createLook.ts'
import { destroyPreviewStorage } from '../../../lib/studio/previewStorage.ts'
import { setOverlayPreviewRequested } from '../../../lib/studio/previewFloat.ts'

/** 应用 id 变化时重置外观订阅并清理上一应用的预览浮层存储。 */
export function useStudioPreviewOverlayReset(studioBag: Record<string, any>) {
  const { app, overlayAppIdRef } = studioBag

  useLayoutEffect(() => {
    resetCreateLookOnAppChange({ notify: true })
    resetCreatePreviewModeOnAppChange({ notify: true })
    const prevId = overlayAppIdRef.current
    if (prevId !== app.id) {
      void destroyPreviewStorage(prevId)
      setOverlayPreviewRequested(prevId, false)
      setOverlayPreviewRequested(app.id, false)
      overlayAppIdRef.current = app.id
    }
  }, [app.id, overlayAppIdRef])
}