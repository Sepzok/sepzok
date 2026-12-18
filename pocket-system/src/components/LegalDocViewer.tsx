import { useLocale, useT } from '../lib/i18n/react'
import { LEGAL_DOCS, legalDocPath, type LegalDocId } from '../lib/legal/docs.ts'
import { Modal } from './Modal'

/**
 * Read-only legal document inside the app.
 *
 * Legal pages are bundled assets served from the WebView's own origin, so
 * they must be shown in-app. Handing that URL to the system browser or a new
 * window opens an address only this WebView can resolve.
 */
export function LegalDocViewer({
  docId,
  onClose,
}: {
  docId: LegalDocId | null
  onClose: () => void
}) {
  const t = useT()
  const locale = useLocale()
  const doc = docId ? LEGAL_DOCS.find((d) => d.id === docId) : undefined
  if (!doc) return null
  const title = t(doc.titleKey)
  return (
    <Modal
      className="decision-surface"
      title={title}
      confirmLabel={t('settings.online.legal.reconsentBack')}
      showCancel={false}
      onConfirm={onClose}
      onCancel={onClose}
      bodyClassName="has-legal-frame"
      layer="legal-doc"
    >
      <iframe
        title={title}
        src={legalDocPath(doc.id, locale)}
        className="legal-doc-frame legal-reconsent-frame"
        data-testid="legal-doc-viewer-frame"
      />
    </Modal>
  )
}
