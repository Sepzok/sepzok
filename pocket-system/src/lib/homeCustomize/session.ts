/**
 * Home customization session: one conversation about the user's home apps
 * (sort, rename, icons, archive), with a plan the user confirms before anything
 * is written. State lives here, not in a component, so the chat face, the plan
 * face and the foot (each a registered companion page) read the same session.
 *
 * Views never reach in from outside: a request opens the sheet, faces read the
 * snapshot, the host port (apps, key, refresh) is bound by the mounted sheet.
 */
import type { ApiSettings, PocketApp } from '../../types'
import { listApps } from '../db'
import { isPointsUnavailableError } from '../cloud/pointsSpendGuard.ts'
import type { PointsGateSnapshot } from '../cloud/pointsGate.ts'
import {
  recordAndKeepMessage,
  recordAndSoftMessage,
} from '../diagnostics/userFacingError'
import { t } from '../i18n/runtime.ts'
import { exitHomeManage } from '../library/homeManage.ts'
import {
  applyMutations,
  mutationKey,
  summarizeMutations,
  validateMutationsAgainstApps,
  type MutationPlan,
} from '../libraryAssistant/mutations'
import {
  runLibraryAssistantChat,
  runQuickClassify,
  runQuickOneshotDetect,
} from '../libraryAssistant/run'
import { publishLibraryAssistantOverlay } from '../mobile/libraryAssistantOverlay.ts'
import type { PickedImage } from '../pickImageFiles'
import { loadSettings } from '../settings'
import type { HomeCustomizeFace, HomeCustomizeSurface } from './ids.ts'

export type HomeCustomizeLine = {
  role: 'user' | 'assistant' | 'status'
  content: string
  images?: PickedImage[]
}

/** What the mounted sheet lends the session: the apps, the key, the refresh. */
export type HomeCustomizeHost = {
  hasKey: boolean
  apps: PocketApp[]
  onApplied: () => Promise<void>
  onGoSettings: (page?: import('../settingsNav.ts').SettingsPage) => void
  onOpenSpeechSettings?: () => void
}

export type HomeCustomizeState = {
  open: boolean
  surface: HomeCustomizeSurface | null
  lines: readonly HomeCustomizeLine[]
  plan: MutationPlan | null
  selected: ReadonlySet<string>
  /**
   * Face the sheet is on. A new plan brings it to the plan; the face keys move
   * it (the package follows the stage back into here). Kept across a close,
   * so the same talk resumes where it was.
   */
  face: HomeCustomizeFace
  busy: boolean
  status: string
  error: string
  pointsGate: PointsGateSnapshot | null
  input: string
  draftImages: PickedImage[]
  /** Opening ask, sent once by the mounted sheet. */
  pendingAsk: string | null
}

const TAGS = { kind: 'host' as const, tags: ['library-assistant'] }

function initialState(): HomeCustomizeState {
  return {
    open: false,
    surface: null,
    lines: [],
    plan: null,
    selected: new Set(),
    face: 'chat',
    busy: false,
    status: '',
    error: '',
    pointsGate: null,
    input: '',
    draftImages: [],
    pendingAsk: null,
  }
}

let state = initialState()
let host: HomeCustomizeHost | null = null
let abort: AbortController | null = null
const listeners = new Set<() => void>()

function set(patch: Partial<HomeCustomizeState>): void {
  state = { ...state, ...patch }
  for (const fn of listeners) fn()
}

export function getHomeCustomizeState(): HomeCustomizeState {
  return state
}

export function subscribeHomeCustomize(fn: () => void): () => void {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

export function bindHomeCustomizeHost(next: HomeCustomizeHost | null): void {
  host = next
  for (const fn of listeners) fn()
}

export function getHomeCustomizeHost(): HomeCustomizeHost | null {
  return host
}

function requireHost(): HomeCustomizeHost {
  if (!host) throw new Error('定制对话未挂载')
  return host
}

/**
 * Open the customization conversation on one surface. An ask is sent as the
 * first message once the sheet is mounted; a plan opens straight on the plan.
 */
export function requestHomeCustomize(req: {
  surface: HomeCustomizeSurface
  ask?: string
  plan?: MutationPlan
}): void {
  const ask = req.ask?.trim() || null
  set({ open: true, surface: req.surface, pendingAsk: ask })
  publishLibraryAssistantOverlay(true)
  if (req.plan) adoptPlan(req.plan)
}

export function closeHomeCustomize(): void {
  abort?.abort()
  abort = null
  if (!state.open && !state.busy) return
  const wasHome = state.surface === 'home'
  set({
    open: false,
    surface: null,
    busy: false,
    status: '',
    error: '',
    pointsGate: null,
    pendingAsk: null,
  })
  publishLibraryAssistantOverlay(false)
  if (wasHome) exitHomeManage()
}

/**
 * The surface that showed the conversation is gone (manage mode left, view
 * unmounted): close it and forget the conversation, so the next one starts
 * clean. Another surface's open conversation is left alone.
 */
export function endHomeCustomize(surface: HomeCustomizeSurface): void {
  if (state.surface !== surface) return
  abort?.abort()
  abort = null
  state = initialState()
  for (const fn of listeners) fn()
  publishLibraryAssistantOverlay(false)
}

/** Workspace / account switch: drop the whole customize talk, including closed-but-kept lines. */
export function resetHomeCustomizeForWorkspaceSwitch(): void {
  abort?.abort()
  abort = null
  host = null
  state = initialState()
  for (const fn of listeners) fn()
  publishLibraryAssistantOverlay(false)
}

const mountedSurfaces: Record<HomeCustomizeSurface, number> = {
  home: 0,
  library: 0,
}

/**
 * A surface that can show the conversation is mounted. When the last one for a
 * surface goes away the conversation ends. The check runs after the current
 * task, so a remount in the same commit (a dev double mount) keeps it.
 */
export function mountHomeCustomizeSurface(
  surface: HomeCustomizeSurface,
): () => void {
  mountedSurfaces[surface] += 1
  return () => {
    mountedSurfaces[surface] -= 1
    queueMicrotask(() => {
      if (mountedSurfaces[surface] === 0) endHomeCustomize(surface)
    })
  }
}

/** The sheet moved to this face (a face key was pressed). */
export function setHomeCustomizeFace(face: HomeCustomizeFace): void {
  if (state.face === face) return
  set({ face })
}

export function setHomeCustomizeInput(value: string): void {
  set({ input: value })
}

export function setHomeCustomizeDraftImages(
  next: PickedImage[] | ((prev: PickedImage[]) => PickedImage[]),
): void {
  set({
    draftImages: typeof next === 'function' ? next(state.draftImages) : next,
  })
}

export function setHomeCustomizeError(message: string): void {
  set({ error: message })
}

function adoptPlan(next: MutationPlan | null): void {
  if (!next) {
    set({ plan: null, selected: new Set(), face: 'chat' })
    return
  }
  set({
    plan: next,
    selected: new Set(next.mutations.map(mutationKey)),
    face: next.mutations.length > 0 ? 'plan' : 'chat',
  })
}

export function discardHomeCustomizePlan(): void {
  adoptPlan(null)
}

export function toggleHomeCustomizeMutation(key: string): void {
  const next = new Set(state.selected)
  if (next.has(key)) next.delete(key)
  else next.add(key)
  set({ selected: next })
}

async function runWithSettings(
  fn: (settings: ApiSettings, signal: AbortSignal) => Promise<void>,
): Promise<void> {
  const h = requireHost()
  if (!h.hasKey) {
    set({
      error: recordAndKeepMessage(
        t('library.assistant.errorNeedAi'),
        t('library.assistant.errorNeedAi'),
        TAGS,
      ),
    })
    return
  }
  abort?.abort()
  const ac = new AbortController()
  abort = ac
  set({
    busy: true,
    error: '',
    pointsGate: null,
    status: t('library.assistant.statusRequesting'),
  })
  try {
    await fn(loadSettings(), ac.signal)
  } catch (err) {
    if (ac.signal.aborted) return
    set({
      pointsGate: isPointsUnavailableError(err) ? err.snapshot : null,
      error: recordAndSoftMessage(err, TAGS),
    })
  } finally {
    if (abort === ac) {
      set({ busy: false, status: '' })
      abort = null
    }
  }
}

function appendLine(line: HomeCustomizeLine): void {
  set({ lines: [...state.lines, line] })
}

function onEvent(e: { type: string; text?: string; plan?: MutationPlan }): void {
  if (e.type === 'status' && e.text) set({ status: e.text })
  if (e.type === 'assistant' && e.text) {
    appendLine({ role: 'assistant', content: e.text })
  }
  if (e.type === 'propose' && e.plan) {
    adoptPlan(e.plan)
    // Short ready line only — full rationale stays on the plan card.
    const ready = e.text?.trim()
    if (ready) appendLine({ role: 'status', content: ready })
  }
  if (e.type === 'error' && e.text) {
    set({ error: recordAndKeepMessage(e.text, e.text, TAGS) })
  }
}

export function runHomeCustomizeQuick(kind: 'classify' | 'oneshot'): void {
  const h = requireHost()
  void runWithSettings(async (settings, signal) => {
    appendLine({
      role: 'user',
      content: t(
        kind === 'classify'
          ? 'library.assistant.quickClassifyUser'
          : 'library.assistant.quickOneshotUser',
      ),
    })
    const run = kind === 'classify' ? runQuickClassify : runQuickOneshotDetect
    // Chat lines come only from onEvent — do not append result.assistantText
    // again (that duplicated bubbles when the model replied without a plan).
    const result = await run({ settings, apps: h.apps, signal, onEvent })
    if (result.plan) adoptPlan(result.plan)
  })
}

export function sendHomeCustomizeMessage(
  text: string,
  images: PickedImage[] = [],
): void {
  const h = requireHost()
  if ((!text && !images.length) || state.busy) return
  const history = state.lines
    .filter((l) => l.role === 'user' || l.role === 'assistant')
    .map((l) => ({ role: l.role as 'user' | 'assistant', content: l.content }))
  set({ input: '', draftImages: [] })
  appendLine({
    role: 'user',
    content: text || t('library.assistant.attach'),
    images: images.length ? [...images] : undefined,
  })
  void runWithSettings(async (settings, signal) => {
    const result = await runLibraryAssistantChat({
      settings,
      userPrompt: text || t('library.assistant.imagePrompt'),
      apps: h.apps,
      history,
      signal,
      onEvent,
      imageDataUrls: images.map((i) => i.dataUrl),
    })
    if (result.plan) adoptPlan(result.plan)
  })
}

/** Send what the composer holds. */
export function submitHomeCustomizeInput(): void {
  sendHomeCustomizeMessage(state.input.trim(), state.draftImages)
}

/** Send the opening ask once, when the sheet is mounted and able to run it. */
export function consumeHomeCustomizeAsk(): void {
  const ask = state.pendingAsk
  if (!ask) return
  set({ pendingAsk: null })
  if (!host?.hasKey) return
  sendHomeCustomizeMessage(ask)
}

export async function applyHomeCustomizeSelected(): Promise<void> {
  const h = requireHost()
  const { plan, selected } = state
  if (!plan) return
  const picked = plan.mutations.filter((m) => selected.has(mutationKey(m)))
  if (!picked.length) {
    set({
      error: recordAndKeepMessage(
        t('library.assistant.errorSelectOne'),
        t('library.assistant.errorSelectOne'),
        TAGS,
      ),
    })
    return
  }
  set({ busy: true, error: '' })
  try {
    const fresh = await listApps()
    const { ok, errors } = validateMutationsAgainstApps(picked, fresh)
    if (errors.length) {
      set({
        error: recordAndKeepMessage(
          errors.slice(0, 3).join(t('library.assistant.errorJoin')),
          '',
          TAGS,
        ),
      })
    }
    if (!ok.length) return
    const { applied, errors: applyErrors } = await applyMutations(ok)
    if (applyErrors.length) {
      set({
        error: recordAndKeepMessage(
          applyErrors.join(t('library.assistant.errorJoin')),
          '',
          TAGS,
        ),
      })
    }
    appendLine({
      role: 'status',
      content: t('library.assistant.applied', {
        count: applied,
        summary: summarizeMutations(ok),
      }),
    })
    adoptPlan(null)
    await h.onApplied()
  } catch (err) {
    set({ error: recordAndSoftMessage(err, TAGS) })
  } finally {
    set({ busy: false })
  }
}

export function resetHomeCustomizeForTests(): void {
  abort?.abort()
  abort = null
  host = null
  state = initialState()
  publishLibraryAssistantOverlay(false)
  for (const fn of listeners) fn()
}
