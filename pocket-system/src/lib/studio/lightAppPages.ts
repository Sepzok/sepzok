/** Companion page ids of the create work stages (one source for chrome and bubbles). */
export const LIGHT_APP_PAGE = {
  chat: 'light-app-chat',
  idea: 'light-app-idea',
  plan: 'light-app-plan',
  preview: 'light-app-preview',
  history: 'light-app-history',
  run: 'light-app-run',
} as const

export type LightAppPageAction = 'plan' | 'preview'
