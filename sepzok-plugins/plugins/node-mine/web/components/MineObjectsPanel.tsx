import { useCallback, useEffect, useMemo, useState } from 'react'
import { SettingsActionRow } from '../../../../src/components/SettingsActionRow'
import { SettingsGroup } from '../../../../src/components/SettingsGroup'
import { useT } from '../../../../src/lib/i18n/react'
import { getCloudSessionToken } from '../../../../src/lib/cloud/prefs.ts'
import {
  buildMineObjectPairText,
  createMineObject,
  disableMineObject,
  listMineObjects,
  type MineObject,
} from '../../../../src/lib/mineObjects/index.ts'
import { encodeJoinQrSvg } from '../../../../src/lib/joinQr.ts'
import { recordAndSoftMessage } from '../../../../src/lib/diagnostics/userFacingError.ts'

type Props = {
  onMessage?: (msg: string) => void
  onError?: (msg: string) => void
}

/**
 * Web「我的」随造对象：登录后建立 / 查看 / 停用，并出示 sepzok-device 配对串。
 * 没有「去连接设备」；手机扫码 / 桌面粘贴走阶段 1 确认。
 */
export function MineObjectsPanel({ onMessage, onError }: Props) {
  const t = useT()
  const [loggedIn, setLoggedIn] = useState(() => Boolean(getCloudSessionToken()))
  const [objects, setObjects] = useState<MineObject[]>([])
  const [name, setName] = useState('')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const refresh = useCallback(() => {
    const ok = Boolean(getCloudSessionToken())
    setLoggedIn(ok)
    if (!ok) {
      setObjects([])
      setSelectedId(null)
      return
    }
    const rows = listMineObjects({ includeDisabled: true })
    setObjects(rows)
    setSelectedId((prev) => {
      if (prev && rows.some((r) => r.id === prev && r.status === 'active')) {
        return prev
      }
      const firstActive = rows.find((r) => r.status === 'active')
      return firstActive?.id ?? null
    })
  }, [])

  useEffect(() => {
    refresh()
  }, [refresh])

  const selected = useMemo(
    () => objects.find((o) => o.id === selectedId && o.status === 'active') || null,
    [objects, selectedId],
  )

  const pairText = useMemo(() => {
    if (!selected) return ''
    try {
      return buildMineObjectPairText(selected)
    } catch {
      return ''
    }
  }, [selected])

  const qrSvg = useMemo(
    () => (pairText ? encodeJoinQrSvg(pairText) : ''),
    [pairText],
  )

  if (!loggedIn) {
    return (
      <div data-testid="mine-objects-panel">
        <SettingsGroup title={t('settings.mineObjects.title')}>
          <p className="field-hint" data-testid="mine-objects-login-needed">
            {t('settings.mineObjects.loginNeeded')}
          </p>
        </SettingsGroup>
      </div>
    )
  }

  return (
    <div data-testid="mine-objects-panel">
      <SettingsGroup title={t('settings.mineObjects.title')}>
        <p className="field-hint" data-testid="mine-objects-hint">
          {t('settings.mineObjects.hint')}
        </p>
        <label className="field-hint">
          {t('settings.mineObjects.nameLabel')}
          <input
            className="field"
            data-testid="mine-objects-name-input"
            value={name}
            maxLength={64}
            placeholder={t('settings.mineObjects.namePlaceholder')}
            onChange={(e) => setName(e.target.value)}
          />
        </label>
        <SettingsActionRow
          testId="mine-objects-create"
          title={t('settings.mineObjects.create')}
          onClick={() => {
            setBusy(true)
            try {
              const created = createMineObject({ name })
              setName('')
              setSelectedId(created.id)
              refresh()
              onMessage?.(t('settings.mineObjects.created'))
            } catch (err) {
              onError?.(recordAndSoftMessage(err, { tags: ['MineObjectsPanel'] }))
            } finally {
              setBusy(false)
            }
          }}
        />
      </SettingsGroup>

      <SettingsGroup title={t('settings.mineObjects.listTitle')}>
        {objects.length === 0 ? (
          <p className="field-hint" data-testid="mine-objects-empty">
            {t('settings.mineObjects.empty')}
          </p>
        ) : (
          <ul className="mine-devices-list" data-testid="mine-objects-list">
            {objects.map((o) => (
              <li key={o.id} className="mine-devices-row">
                <button
                  type="button"
                  className="settings-text-action"
                  data-testid={`mine-object-select-${o.id}`}
                  disabled={o.status !== 'active' || busy}
                  onClick={() => setSelectedId(o.id)}
                  style={{
                    fontWeight: selectedId === o.id ? 700 : 500,
                    textAlign: 'left',
                    flex: 1,
                  }}
                >
                  <span data-testid={`mine-object-name-${o.id}`}>{o.name}</span>
                  {o.status === 'disabled' ? (
                    <span className="field-hint">
                      {' '}
                      ({t('settings.mineObjects.disabledBadge')})
                    </span>
                  ) : null}
                </button>
                {o.status === 'active' ? (
                  <button
                    type="button"
                    className="settings-text-action"
                    data-testid={`mine-object-disable-${o.id}`}
                    disabled={busy}
                    onClick={() => {
                      setBusy(true)
                      try {
                        disableMineObject(o.id)
                        refresh()
                        onMessage?.(t('settings.mineObjects.disabled'))
                      } catch (err) {
                        onError?.(
                          recordAndSoftMessage(err, { tags: ['MineObjectsPanel'] }),
                        )
                      } finally {
                        setBusy(false)
                      }
                    }}
                  >
                    {t('settings.mineObjects.disable')}
                  </button>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </SettingsGroup>

      {selected ? (
        <SettingsGroup title={t('settings.mineObjects.pairTitle')}>
          <p className="field-hint" data-testid="mine-objects-pair-hint">
            {t('settings.mineObjects.pairHint')}
          </p>
          {qrSvg ? (
            <div
              className="mine-devices-pair-qr"
              data-testid="mine-objects-pair-qr"
              // eslint-disable-next-line react/no-danger -- host-generated QR SVG
              dangerouslySetInnerHTML={{ __html: qrSvg }}
            />
          ) : null}
          <label className="field-hint">
            {t('settings.mineObjects.pairStringLabel')}
            <textarea
              className="field"
              data-testid="mine-objects-pair-string"
              readOnly
              rows={3}
              value={pairText}
            />
          </label>
          <SettingsActionRow
            testId="mine-objects-pair-copy"
            title={t('settings.mineObjects.pairCopy')}
            onClick={async () => {
              if (!pairText) return
              try {
                await navigator.clipboard.writeText(pairText)
                onMessage?.(t('settings.mineObjects.pairCopied'))
              } catch (err) {
                onError?.(recordAndSoftMessage(err, { tags: ['MineObjectsPanel'] }))
              }
            }}
          />
        </SettingsGroup>
      ) : null}
    </div>
  )
}
