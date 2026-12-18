import { useEffect, useState } from 'react'
import { listLanCandidates } from './api.ts'

type Props = {
  value: string
  onPick: (host: string) => void
  t: (key: string) => string
}

/** Pick a LAN address. The typed origin stays available beside this list. */
export function LanPick({ value, onPick, t }: Props) {
  const [hosts, setHosts] = useState<string[]>([])
  useEffect(() => {
    let cancelled = false
    void listLanCandidates()
      .then((rows) => {
        if (!cancelled) setHosts(rows)
      })
      .catch(() => {
        if (!cancelled) setHosts([])
      })
    return () => {
      cancelled = true
    }
  }, [])
  if (!hosts.length) return null
  return (
    <div className="sepzok-saas-lan" data-testid="sepzok-lan-candidates">
      <span className="sepzok-saas-label">{t('form.lan')}</span>
      <div className="sepzok-saas-lan-row">
        {hosts.map((host) => (
          <button
            key={host}
            type="button"
            className="sepzok-saas-btn"
            data-testid={`sepzok-lan-${host}`}
            aria-pressed={value === host}
            onClick={() => onPick(host)}
          >
            {host}
          </button>
        ))}
      </div>
    </div>
  )
}
