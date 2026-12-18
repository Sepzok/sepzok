import { useT } from '../lib/i18n/react'

export function PackSourceLinks(props: {
  pocket?: string
  original?: string
  className?: string
  /** Render links only, when already inside a disclosure. */
  bare?: boolean
}) {
  const t = useT()
  const pocket = props.pocket?.trim() || ''
  const original = props.original?.trim() || ''
  if (!pocket && !original) return null

  const links = (
    <div className={['pack-source-links', props.className].filter(Boolean).join(' ')}>
      {pocket ? (
        <a className="pack-source-link" href={pocket} target="_blank" rel="noreferrer">
          {t('settings.packLinks.hosted')}
        </a>
      ) : null}
      {original ? (
        <a className="pack-source-link" href={original} target="_blank" rel="noreferrer">
          {t('settings.packLinks.original')}
        </a>
      ) : null}
    </div>
  )

  if (props.bare) return links

  return (
    <details className="settings-pack-more">
      <summary>{t('settings.packLinks.label')}</summary>
      {links}
    </details>
  )
}
