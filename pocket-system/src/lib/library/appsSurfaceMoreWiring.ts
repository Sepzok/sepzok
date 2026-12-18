import {
  buildAppsSurfaceMoreItems,
  type AppsSurfaceMoreId,
} from '../appsActionItems.ts'

export type AppsSurfaceMoreHandlers = {
  onCategories: () => void
  onAssistant: () => void
  onArchived: () => void
  onMultiSelect: () => void
  onPermissions: () => void
  onInspectCode: () => void
  /** Unused on home / library manage (filtered out). */
  onCreate?: () => void
}

export type AppsSurfaceMoreLabels = Record<AppsSurfaceMoreId, string>

/**
 * Same plus-menu rows as LibraryView manage head: drop create + layout,
 * gate multiSelect / inspectCode, wire onClick.
 */
export function wireAppsSurfaceMoreItems(input: {
  labels: AppsSurfaceMoreLabels
  groupLabels: { organize: string; inspect: string }
  showArchived: boolean
  activeAppsCount: number
  advancedInspect: boolean
  /** The channel carries the customization conversation (`isHomeCustomizeAvailable`). */
  assistantAvailable: boolean
  handlers: AppsSurfaceMoreHandlers
}): Array<{
  id: string
  label: string
  group?: string
  groupLabel?: string
  onClick: () => void
}> {
  return buildAppsSurfaceMoreItems(input.labels, {
    layout: 'list',
    groupLabels: input.groupLabels,
  })
    .filter((item) => {
      if (item.id === 'layoutGrid' || item.id === 'layoutList') return false
      if (item.id === 'create') return false
      if (item.id === 'multiSelect') {
        return !input.showArchived && input.activeAppsCount > 0
      }
      if (item.id === 'inspectCode') return input.advancedInspect
      if (item.id === 'assistant') return input.assistantAvailable
      return true
    })
    .map((item) => ({
      ...item,
      onClick: () => {
        const id = item.id as AppsSurfaceMoreId
        if (id === 'create') {
          input.handlers.onCreate?.()
          return
        }
        if (id === 'multiSelect') {
          input.handlers.onMultiSelect()
          return
        }
        if (id === 'categories') {
          input.handlers.onCategories()
          return
        }
        if (id === 'assistant') {
          input.handlers.onAssistant()
          return
        }
        if (id === 'permissions') {
          input.handlers.onPermissions()
          return
        }
        if (id === 'inspectCode') {
          input.handlers.onInspectCode()
          return
        }
        input.handlers.onArchived()
      },
    }))
}
