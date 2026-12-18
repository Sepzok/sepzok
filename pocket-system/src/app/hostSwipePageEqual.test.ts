import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { hostSwipePagePropsEqual } from './hostSwipePageEqual.ts'
import type { AppRouterProps } from './AppRouter.tsx'

function baseProps(over: Partial<AppRouterProps> = {}): AppRouterProps {
  return {
    apps: [],
    recentAppsForBar: [],
    pendingCreateId: null,
    pendingDraftApp: null,
    settings: {} as AppRouterProps['settings'],
    librarySurface: 'manage',
    libraryPane: null,
    libraryDetailAppId: null,
    libraryPermissionAppId: null,
    bootMessage: '',
    bootError: '',
    appPresentation: 'workbench',
    runReloadToken: 0,
    activeId: null,
    ...over,
  } as AppRouterProps
}

describe('hostSwipePagePropsEqual', () => {
  it('parked skips catalog and appId churn until unparked', () => {
    const settings = {} as AppRouterProps['settings']
    const parked = {
      props: baseProps({ apps: [], settings, activeId: null }),
      view: 'library' as const,
      appId: null,
      active: false,
    }
    assert.equal(
      hostSwipePagePropsEqual(parked, {
        ...parked,
        appId: 'studio-app',
        props: baseProps({
          apps: [{ id: 'x' } as never],
          settings,
          activeId: 'studio-app',
          recentAppsForBar: [{ id: 'x', name: 'X' }],
        }),
      }),
      true,
    )
  })

  it('re-renders when active flips', () => {
    const parked = {
      props: baseProps(),
      view: 'scene' as const,
      active: false,
    }
    assert.equal(
      hostSwipePagePropsEqual(parked, { ...parked, active: true }),
      false,
    )
  })

  it('live pages still track apps', () => {
    const settings = {} as AppRouterProps['settings']
    const live = {
      props: baseProps({ apps: [], settings }),
      view: 'library' as const,
      active: true,
    }
    assert.equal(
      hostSwipePagePropsEqual(live, {
        ...live,
        props: baseProps({ apps: [{ id: 'x' } as never], settings }),
      }),
      false,
    )
  })
})
