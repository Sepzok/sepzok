import { createElement, useCallback, useEffect, useState, type ReactElement } from 'react'
import { DeviceRemoveConfirm } from '../../../src/components/DeviceRemoveConfirm'
import { DeviceRenameModal } from '../../../src/components/DeviceRenameModal'
import { DeviceRosterRow } from '../../../src/components/DeviceRosterRow'
import { HostToast } from '../../../src/components/HostToast.tsx'
import { SettingsGroup } from '../../../src/components/SettingsGroup'
import { recordAndSoftMessage } from '../../../src/lib/diagnostics/userFacingError.ts'
import { useT } from '../../../src/lib/i18n/react'
import {
  ensureLocalMineDevice,
  getMineDevice,
  listMineHomePeerDevices,
  removeMineDevice,
  renameMineDevice,
  subscribeMineDevices,
  type MineDevice,
} from '../../../src/lib/mineBridge.ts'
import { isOpenAppReplicaAvailable, setMinePeerOrigin } from '../../../src/lib/replicaBridge.ts'

/** Body of the plugin section `plugin:node-base` in the 设备与互联 hub. */
export function NodeBaseSettingsPage(): ReactElement {
  const t = useT()
  const [localId, setLocalId] = useState('')
  const [localName, setLocalName] = useState('')
  const [paired, setPaired] = useState<MineDevice[]>([])
  const [removeTarget, setRemoveTarget] = useState<MineDevice | null>(null)
  const [renameOpen, setRenameOpen] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  const refresh = useCallback(() => {
    const local = ensureLocalMineDevice()
    setLocalId(local.deviceId)
    setLocalName(local.name)
    setPaired(listMineHomePeerDevices().filter((d) => d.deviceId !== local.deviceId))
  }, [])

  useEffect(() => {
    refresh()
    return subscribeMineDevices(refresh)
  }, [refresh])

  const showError = (err: unknown) => {
    setMessage('')
    setError(recordAndSoftMessage(err, { tags: ['node-base', 'settings'] }))
  }

  return createElement(
    'div',
    { className: 'settings-stack', 'data-testid': 'settings-plugin-node-base' },
    createElement(HostToast, { message, onDismiss: () => setMessage('') }),
    createElement(HostToast, {
      message: error,
      tone: 'error',
      onDismiss: () => setError(''),
    }),
    createElement(
      SettingsGroup,
      { title: t('settings.node.base.localTitle') },
      createElement(
        'div',
        { className: 'mine-devices-row' },
        createElement(DeviceRosterRow, {
          name: localName,
          nameClassName: 'mine-devices-name',
          nameTestId: 'node-base-local-name',
        }),
        createElement(
          'span',
          { className: 'mine-devices-row-actions' },
          createElement(
            'button',
            {
              type: 'button',
              className: 'settings-text-action',
              'data-testid': 'node-base-local-rename',
              onClick: () => setRenameOpen(true),
            },
            t('settings.node.base.rename'),
          ),
        ),
      ),
    ),
    createElement(
      SettingsGroup,
      { title: t('settings.node.base.pairedTitle') },
      paired.length === 0
        ? createElement(
            'p',
            { className: 'settings-section-preview' },
            t('settings.node.base.pairedEmpty'),
          )
        : createElement(
            'ul',
            { className: 'mine-devices-list', 'data-testid': 'node-base-paired-list' },
            paired.map((d) =>
              createElement(
                'li',
                { key: d.deviceId, className: 'mine-devices-row' },
                createElement(DeviceRosterRow, {
                  name: d.name,
                  nameClassName: 'mine-devices-name',
                }),
                createElement(
                  'span',
                  { className: 'mine-devices-row-actions' },
                  createElement(
                    'button',
                    {
                      type: 'button',
                      className: 'settings-text-action is-danger',
                      'data-testid': `node-base-paired-remove-${d.deviceId}`,
                      onClick: () => setRemoveTarget(d),
                    },
                    t('settings.node.base.remove'),
                  ),
                ),
              ),
            ),
          ),
    ),
    removeTarget
      ? createElement(DeviceRemoveConfirm, {
          name: removeTarget.name,
          onCancel: () => setRemoveTarget(null),
          onConfirm: () => {
            const d = removeTarget
            setRemoveTarget(null)
            const existing = getMineDevice(d.deviceId)
            removeMineDevice(d.deviceId)
            if (existing?.origin && isOpenAppReplicaAvailable()) {
              void setMinePeerOrigin(existing.origin, false).catch(showError)
            }
            refresh()
            setMessage(t('settings.node.base.removed'))
          },
        })
      : null,
    renameOpen
      ? createElement(DeviceRenameModal, {
          name: localName,
          onCancel: () => setRenameOpen(false),
          onConfirm: (next: string) => {
            setRenameOpen(false)
            renameMineDevice(localId, next)
            refresh()
          },
        })
      : null,
  )
}
