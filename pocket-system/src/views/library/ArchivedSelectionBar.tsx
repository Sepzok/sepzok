import { Button } from '../../components/Button'
import { useT } from '../../lib/i18n/react'

export function ArchivedSelectionBar({
  selectedIds,
  onRestore,
  onPurge,
}: {
  selectedIds: ReadonlySet<string>
  onRestore: (ids: string[]) => void
  onPurge: (ids: string[]) => void
}) {
  const t = useT()
  const count = selectedIds.size
  return (
    <div className="library-batch-bar archive-selection-bar">
      <span role="status">{t('library.batch.selected', { count })}</span>
      <Button size="sm" disabled={!count} onClick={() => onRestore([...selectedIds])}>
        {t('library.apps.action.restore')}
      </Button>
      <Button size="sm" variant="danger" disabled={!count} onClick={() => onPurge([...selectedIds])}>
        {t('library.apps.action.purge')}
      </Button>
    </div>
  )
}
