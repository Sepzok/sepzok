/**
 * Host compose-from-share: create a new light-app seeded with shared material.
 * Shared links are fetched (Sepzok cloud /v1/web-page). Material lands in
 * createDraft.ideaNotes and Studio opens theme brainstorm (not agent auto-send).
 */

import { withStoredName } from './appNames.ts'
import { createEmptyApp, putApp } from './db'
import { t } from './i18n/runtime.ts'
import type { LightAppSharePayload, NativeSharePayload } from './shareTarget'
import { toLightAppSharePayload } from './shareTarget'
import { emptyCreateDraft } from './studio/createDraftSnapshot.ts'
import type { PocketApp } from '../types'
import {
  formatPageFetchError,
  formatSharedPageBlock,
  pageTitleAsAppName,
  type FetchSharedPage,
  type SharedPageSnapshot,
} from './webPage.ts'

/** Keep brainstorm notes short enough for the oneshot prompt. */
const SHARE_BRAINSTORM_NOTES_MAX = 2400

function extForImageMime(mime: string): string {
  const m = mime.toLowerCase()
  if (m.includes('png')) return 'png'
  if (m.includes('webp')) return 'webp'
  if (m.includes('gif')) return 'gif'
  return 'jpg'
}

/** Shared payload as brainstorm / notes material (no agent make-app intro). */
export function buildShareBrainstormNotes(
  payload: LightAppSharePayload,
  extras?: { page?: SharedPageSnapshot | null; pageError?: string },
): string {
  const hasPage = Boolean(
    extras?.page?.title?.trim() ||
      extras?.page?.description?.trim() ||
      extras?.page?.text?.trim(),
  )
  const lines: string[] = []
  if (payload.text) {
    lines.push(t('prompts.shareCompose.textLabel'), payload.text, '')
  }
  if (payload.url) {
    lines.push(t('prompts.shareCompose.urlLine', { url: payload.url }), '')
  }
  if (hasPage && extras?.page) {
    lines.push(formatSharedPageBlock(extras.page), '')
  } else if (payload.url && extras?.pageError) {
    lines.push(
      t('prompts.shareCompose.pageFetchFailed', { reason: extras.pageError }),
      '',
    )
  }
  if (payload.image) {
    const ext = extForImageMime(payload.image.mimeType)
    lines.push(t('prompts.shareCompose.imageLine', { ext }), '')
  }
  if (!payload.text && !payload.url && !payload.image) {
    lines.push(t('prompts.shareCompose.emptyPayload'))
  }
  const text = lines.join('\n').trim()
  if (text.length <= SHARE_BRAINSTORM_NOTES_MAX) return text
  return `${text.slice(0, SHARE_BRAINSTORM_NOTES_MAX - 1)}…`
}

/** Agent-shaped seed (intro + material). Theme brainstorm uses buildShareBrainstormNotes. */
export function buildShareSeedMessage(
  payload: LightAppSharePayload,
  extras?: { page?: SharedPageSnapshot | null; pageError?: string },
): string {
  const hasPage = Boolean(
    extras?.page?.title?.trim() ||
      extras?.page?.description?.trim() ||
      extras?.page?.text?.trim(),
  )
  const body = buildShareBrainstormNotes(payload, extras)
  const intro = hasPage
    ? t('prompts.shareCompose.seedIntroWithPage')
    : t('prompts.shareCompose.seedIntro')
  return `${intro}\n\n${body}`.trim()
}

export function applyShareAssetsToApp(
  app: PocketApp,
  payload: LightAppSharePayload,
): PocketApp {
  const files = { ...app.files }
  if (payload.image?.dataUrl) {
    const ext = extForImageMime(payload.image.mimeType)
    files[`shared/share-image.${ext}`] = payload.image.dataUrl
  }
  return { ...app, files }
}

const pendingShareAutoSubmitByApp = new Map<string, string>()
const pendingShareBrainstormByApp = new Set<string>()

export function armShareAutoSubmit(appId: string, draft: string): void {
  const text = draft.trim()
  if (!appId || !text) {
    pendingShareAutoSubmitByApp.delete(appId)
    return
  }
  pendingShareAutoSubmitByApp.set(appId, text)
}

export function peekShareAutoSubmit(appId: string): string | null {
  return pendingShareAutoSubmitByApp.get(appId) ?? null
}

export function clearShareAutoSubmit(appId: string): void {
  pendingShareAutoSubmitByApp.delete(appId)
}

export function consumeShareAutoSubmit(appId: string): string | null {
  const draft = peekShareAutoSubmit(appId)
  if (!draft) return null
  clearShareAutoSubmit(appId)
  return draft
}

export function armShareBrainstorm(appId: string): void {
  if (!appId) return
  pendingShareBrainstormByApp.add(appId)
}

export function consumeShareBrainstorm(appId: string): boolean {
  if (!appId || !pendingShareBrainstormByApp.has(appId)) return false
  pendingShareBrainstormByApp.delete(appId)
  return true
}

export function clearShareBrainstorm(appId: string): void {
  pendingShareBrainstormByApp.delete(appId)
}

async function defaultFetchPage(url: string): Promise<SharedPageSnapshot> {
  const { fetchSharedPage } = await import('./cloud/webPage.ts')
  return fetchSharedPage(url)
}

export async function prepareComposeFromShare(
  native: NativeSharePayload,
  opts?: { fetchPage?: FetchSharedPage },
): Promise<{
  app: PocketApp
  seedDraft: string
  autoSubmit: boolean
  openBrainstorm: boolean
}> {
  const light = toLightAppSharePayload(native)
  let page: SharedPageSnapshot | null = null
  let pageError = ''
  if (light.url) {
    try {
      page = await (opts?.fetchPage ?? defaultFetchPage)(light.url)
    } catch (err) {
      pageError = formatPageFetchError(err)
    }
  }
  const title = pageTitleAsAppName(page?.title)
  let app = createEmptyApp(title || t('prompts.shareCompose.newAppName'))
  app.nameIsAutomatic = !title
  app = applyShareAssetsToApp(app, light)
  const ideaNotes = buildShareBrainstormNotes(light, { page, pageError })
  const description =
    page?.description?.trim() ||
    page?.title?.trim() ||
    light.url ||
    light.text?.slice(0, 80) ||
    app.description
  const createDraft = { ...emptyCreateDraft(), ideaNotes }
  app = {
    ...app,
    description,
    createPending: true,
    createDraft,
    updatedAt: Date.now(),
  }
  return {
    app,
    seedDraft: ideaNotes,
    autoSubmit: false,
    openBrainstorm: Boolean(ideaNotes.trim()),
  }
}

export async function composeAppFromShare(
  native: NativeSharePayload,
  opts?: { fetchPage?: FetchSharedPage },
): Promise<{
  app: PocketApp
  seedDraft: string
  autoSubmit: boolean
  openBrainstorm: boolean
}> {
  const prepared = await prepareComposeFromShare(native, opts)
  const app = withStoredName(prepared.app, await putApp(prepared.app))
  return { ...prepared, app }
}
