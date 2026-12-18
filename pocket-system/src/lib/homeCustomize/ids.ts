/**
 * Home customization conversation: the package's page, stage and command ids.
 * One source for the package registration, the session and the tests.
 */
export const HOME_CUSTOMIZE_PAGE = {
  chat: 'home-customize-chat',
  plan: 'home-customize-plan',
} as const

export type HomeCustomizePageId =
  (typeof HOME_CUSTOMIZE_PAGE)[keyof typeof HOME_CUSTOMIZE_PAGE]

/** Owner of this package's quick-command contribution. */
export const HOME_CUSTOMIZE_OWNER = 'home-customize'

export const HOME_CUSTOMIZE_COMMAND = {
  chat: 'home-customize-open-chat',
  plan: 'home-customize-open-plan',
} as const

export const HOME_CUSTOMIZE_COMMAND_IDS = [
  HOME_CUSTOMIZE_COMMAND.chat,
  HOME_CUSTOMIZE_COMMAND.plan,
] as const

/** Where the sheet is mounted. A request opens the sheet on exactly one surface. */
export type HomeCustomizeSurface = 'home' | 'library'

export type HomeCustomizeFace = 'chat' | 'plan'

export function homeCustomizeFaceOfStage(stageId: string | null): HomeCustomizeFace | null {
  if (stageId === HOME_CUSTOMIZE_PAGE.chat) return 'chat'
  if (stageId === HOME_CUSTOMIZE_PAGE.plan) return 'plan'
  return null
}

export function isHomeCustomizeStage(stageId: string | null): boolean {
  return (
    stageId === HOME_CUSTOMIZE_PAGE.chat || stageId === HOME_CUSTOMIZE_PAGE.plan
  )
}
