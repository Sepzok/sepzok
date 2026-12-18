import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { Button } from '../../../src/components/Button'
import { Modal } from '../../../src/components/Modal'
import { TextArea } from '../../../src/components/Field'
import { useT } from '../../../src/lib/i18n/react'
import type { StudioPluginHost } from '../../../src/lib/studio/studioPluginHost'
import { createInspectController } from './controller'

export function PreviewInspectRail({ host }: { host: StudioPluginHost }) {
  const t = useT()
  const controllerRef = useRef<ReturnType<typeof createInspectController> | null>(null)
  if (!controllerRef.current) controllerRef.current = createInspectController(host)
  const controller = controllerRef.current
  useEffect(() => () => controller.dispose(), [controller])
  const state = useSyncExternalStore(controller.subscribe, controller.getState, controller.getState)
  const [note, setNote] = useState('')

  const active = state.status === 'starting' || state.status === 'picking' || state.status === 'capturing'
  return (
    <>
      <Button
        size="sm"
        className="preview-float-rail-btn"
        aria-pressed={active}
        title={t('previewInspect.pick.hint')}
        onClick={() => controller.toggle()}
      >
        {t('previewInspect.pick')}
      </Button>
      {state.status === 'error' &&
        <Modal
          title={t('previewInspect.error.title')}
          cancelLabel={t('previewInspect.close')}
          onCancel={() => controller.cancel()}
        >
          <p>{t(`previewInspect.error.${state.error}`)}</p>
        </Modal>
      }
      {state.status === 'compose' &&
        <Modal
          title={t('previewInspect.dialog.title')}
          confirmLabel={t('previewInspect.send')}
          cancelLabel={t('previewInspect.cancel')}
          confirmDisabled={!note.trim()}
          onConfirm={() => void controller.submit(note)}
          onCancel={() => controller.cancel()}
        >
          <p style={{ margin: '0 0 12px', color: 'var(--pz-text-2, #667)', fontSize: 13 }}>{t('previewInspect.pick.hint')}</p>
          <TextArea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            rows={4}
            autoFocus
            aria-label={t('previewInspect.field.note')}
          />
        </Modal>
      }
    </>
  )
}
