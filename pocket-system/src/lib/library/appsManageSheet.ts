import {
  assembleAppActionSheetItems,
  appsActionSubmenu,
  buildAppsActionItems,
  withAppPermissionsInspectItem,
  type AppsActionSheetId,
} from '../appsActionItems.ts'
import {
  buildAdvancedInspectActionIds,
  inspectTabForAction,
  type AdvancedInspectTab,
} from './advancedInspect.ts'
import { resolveCreatePrompt } from '../studio/createPrompt.ts'
import { castDisplayMenuOn } from '../castBridge.ts'
import { shouldOfferPackLightAppApk } from '../player/eligibility.ts'
import { shouldOfferExportStaticPwa } from '../webPwa/eligibility.ts'
import type { PocketApp } from '../../types'

export type AppsManageSheetLabels = {
  open: string
  edit: string
  delete: string
  category: string
  favorite: string
  shareMine: string
  pin: string
  reposition: string
  rename: string
  setIcon: string
  export: string
  copy: string
  share: string
  packApk: string
  exportWeb: string
  importBackup: string
  castDisplay: string
  officialRepair: string
  reportApp: string
  createPrompt: string
  permissions: string
  inspectCode: string
  inspectData: string
  groupUse: string
  groupLook: string
  groupOrganize: string
  groupShare: string
  groupFeedback: string
  groupInspect: string
  groupDanger: string
}

/**
 * Same per-app ActionSheet rows as LibraryView manage (non-chats).
 * Callers supply updateItems and run(id).
 */
export function buildOrganizeAppActionSheetItems(input: {
  app: PocketApp
  labels: AppsManageSheetLabels
  updateItems?: Array<{
    id: string
    label: string
    group?: string
    groupLabel?: string
    onClick: () => void
  }>
  canCastDisplay: boolean
  packApkReady: boolean
  allowReposition: boolean
  advancedInspect: boolean
  onPermissions: () => void
  onInspect: (tab: AdvancedInspectTab) => void
  run: (id: AppsActionSheetId) => void
}): Array<{
  id: string
  label: string
  group?: string
  groupLabel?: string
  submenu?: string
  danger?: boolean
  onClick: () => void
}> {
  const L = input.labels
  const groupLabels = {
    use: L.groupUse,
    look: L.groupLook,
    organize: L.groupOrganize,
    share: L.groupShare,
    feedback: L.groupFeedback,
    inspect: L.groupInspect,
    danger: L.groupDanger,
  }
  return assembleAppActionSheetItems({
    updateItems: input.updateItems ?? [],
    mainItems: buildAppsActionItems(
      {
        open: L.open,
        edit: L.edit,
        delete: L.delete,
        category: L.category,
        favorite: L.favorite,
        shareMine: L.shareMine,
        pin: L.pin,
        reposition: L.reposition,
        rename: L.rename,
        setIcon: L.setIcon,
        export: L.export,
        copy: L.copy,
        share: L.share,
        packApk: L.packApk,
        exportWeb: L.exportWeb,
        importBackup: L.importBackup,
        castDisplay: L.castDisplay,
        officialRepair: L.officialRepair,
        reportApp: L.reportApp,
        createPrompt: L.createPrompt,
      },
      groupLabels,
    )
      .filter((item) => {
        if (item.id === 'shareMine') return Boolean(L.shareMine)
        if (item.id === 'createPrompt') {
          return Boolean(resolveCreatePrompt(input.app))
        }
        if (item.id === 'castDisplay') {
          return input.canCastDisplay && castDisplayMenuOn()
        }
        if (item.id === 'packApk') {
          return shouldOfferPackLightAppApk(input.app) && input.packApkReady
        }
        if (item.id === 'exportWeb' || item.id === 'importBackup') {
          return shouldOfferExportStaticPwa(input.app)
        }
        if (item.id === 'reposition') return input.allowReposition
        return true
      })
      .map((item) => ({
        ...item,
        onClick: () => input.run(item.id),
      })),
    inspectItems: withAppPermissionsInspectItem(
      buildAdvancedInspectActionIds(input.advancedInspect).map((id) => ({
        id,
        group: 'inspect' as const,
        groupLabel: L.groupInspect,
        submenu: appsActionSubmenu(id),
        label: id === 'inspectCode' ? L.inspectCode : L.inspectData,
        onClick: () => input.onInspect(inspectTabForAction(id)),
      })),
      {
        id: 'permissions',
        group: 'inspect',
        groupLabel: L.groupInspect,
        submenu: 'inspect',
        label: L.permissions,
        onClick: input.onPermissions,
      },
    ),
  })
}
