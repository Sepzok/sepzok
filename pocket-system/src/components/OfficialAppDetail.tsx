import { Button } from './Button'
import { StoreDetailHero, StoreMark } from './store/StoreParts'
import { useT } from '../lib/i18n/react'
import {
  domainLabel,
  shelfRowDomainOf,
  type OfficialTemplateMeta,
} from '../lib/officialTemplates/index.ts'

function applyCta(
  t: (key: string, params?: Record<string, string | number>) => string,
  kind: OfficialTemplateMeta['kind'],
): string {
  if (kind === 'home') return t('library.official.button.applyLayout')
  if (kind === 'skin') return t('library.official.button.applyLook')
  if (kind === 'scene') return t('library.official.button.enableScene')
  return t('library.official.button.try')
}

export function OfficialAppDetail({
  meta,
  hasTrial,
  staleCopy,
  busy,
  allowHeavy,
  onTry,
  onSave,
  onFollowUpdate,
  onReset,
  onApply,
}: {
  meta: OfficialTemplateMeta
  hasTrial: boolean
  staleCopy: boolean
  busy: boolean
  allowHeavy: boolean
  onTry: () => void
  onSave: () => void
  onFollowUpdate: () => void
  onReset?: () => void
  onApply?: () => void
}) {
  const t = useT()
  const isAppKind = meta.kind === 'app' || meta.kind === 'domain'
  const domain = domainLabel(shelfRowDomainOf(meta))
  const role =
    meta.kind === 'app' && meta.shelfRole === 'example'
      ? t('library.official.shelfRole.example')
      : ''
  const needsNet =
    meta.source === 'cloud' ? t('library.official.needsNetwork') : ''
  const heavyHint = meta.heavy
    ? allowHeavy
      ? t('library.official.heavyBadge')
      : t('library.official.heavyNeedsEnable')
    : ''
  const stale = staleCopy
    ? { status: t('library.official.row.updateAvailable') }
    : null

  const actions = isAppKind ? (
    <>
      <Button
        size="sm"
        variant="primary"
        loading={busy}
        disabled={busy}
        onClick={onTry}
      >
        {applyCta(t, meta.kind)}
      </Button>
      <Button
        size="sm"
        variant="ghost"
        disabled={busy}
        onClick={staleCopy ? onFollowUpdate : onSave}
      >
        {staleCopy
          ? t('library.official.button.followUpdate')
          : t('library.official.button.saveToMine')}
      </Button>
      {hasTrial && onReset ? (
        <Button
          className="store-detail-reset"
          size="sm"
          variant="ghost"
          disabled={busy}
          onClick={onReset}
        >
          {t('library.trial.resetOne')}
        </Button>
      ) : null}
    </>
  ) : (
    <Button
      size="sm"
      variant="primary"
      loading={busy}
      disabled={busy}
      onClick={onApply}
    >
      {applyCta(t, meta.kind)}
    </Button>
  )

  return (
    <div className="library-app-detail">
      <StoreDetailHero
        key={meta.id}
        mark={<StoreMark name={meta.name} />}
        title={meta.name}
        description={meta.description}
        subtitle={[domain, role, `v${meta.version}`].filter(Boolean).join(' · ')}
        tags={[heavyHint, needsNet, stale]}
        actions={actions}
      />
    </div>
  )
}
