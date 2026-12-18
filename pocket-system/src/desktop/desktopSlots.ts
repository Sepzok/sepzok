/** Mac / DEV desktop: home = Dock phone popup; other shells full-stage; runs = phone frames. */

import { isHostUiDesktop } from '../lib/hostUiKind.ts'

export const DESKTOP_MAX_SLOTS = 8
export const DESKTOP_PHONE_W = 390
export const DESKTOP_PHONE_H = 844
export const DESKTOP_PHONE_ASPECT = DESKTOP_PHONE_W / DESKTOP_PHONE_H
export const DESKTOP_LAYOUT_GAP = 12

export type DesktopSlotView =
  | { kind: 'home' }
  | { kind: 'project' }
  | { kind: 'studio' }
  | { kind: 'library' }
  | { kind: 'discover' }
  | { kind: 'settings' }
  | { kind: 'run'; appId: string }

export type DesktopShellView = Exclude<DesktopSlotView, { kind: 'run' }>

/** Stage-pixel frame for a phone slot. */
export type DesktopPhoneFrame = {
  x: number
  y: number
  w: number
  h: number
  /** User-dragged; auto layout must not move this frame. */
  manual: boolean
}

export type DesktopSlot = {
  id: string
  view: DesktopSlotView
  /** Pinned slots are not replaced by LRU when the grid is full. */
  pinned: boolean
  lastFocusedAt: number
  frame?: DesktopPhoneFrame
}

export type DesktopDockPlacement = 'bottom' | 'left' | 'right' | 'auto'

export type DesktopPhoneLayoutPick = {
  cols: number
  rows: number
  phoneW: number
  phoneH: number
}

/** Shell chrome pages use a full-page stage; only `run` uses the phone grid. */
export function isDesktopShellView(view: DesktopSlotView): view is DesktopShellView {
  return view.kind !== 'run'
}

function readTruthyQueryFlag(key: string): boolean {
  try {
    const raw = new URLSearchParams(window.location.search).get(key)
    if (raw == null) return false
    const v = raw.trim().toLowerCase()
    return v === '' || v === '1' || v === 'true' || v === 'yes'
  } catch {
    return false
  }
}

/**
 * True when hostUiKind is desktop (Mac shell, Vite desktop entry, DSH desktop
 * view). Enables DesktopCompositor (dock + light-app phone frames).
 * Thin wrap over {@link isHostUiDesktop} — call sites keep this name.
 */
export function isDesktopGridEnabled(): boolean {
  return isHostUiDesktop()
}

/**
 * DSH Sepzok desktop view embed (`?pocket-dsh-desktop=1`): wallpaper / host
 * class only. Home is a transient launcher popup for every desktop grid
 * (DSH + Mac / DEV); this flag does not pin a home phone slot.
 */
export function isDesktopHomePhoneShellEnabled(): boolean {
  if (typeof window === 'undefined') return false
  return readTruthyQueryFlag('pocket-dsh-desktop')
}

/** Stable key for focus-view sync (avoids effect loops when onFocusView identity churns). */
export function desktopFocusViewKey(view: DesktopSlotView): string {
  return view.kind === 'run' ? `run:${view.appId}` : view.kind
}

export function createHomeSlot(now = Date.now()): DesktopSlot {
  return {
    id: `slot-home-${now}`,
    view: { kind: 'home' },
    pinned: true,
    lastFocusedAt: now,
  }
}

export function resolveDockPlacement(
  preference: DesktopDockPlacement,
  width: number,
  height: number,
): 'bottom' | 'left' | 'right' {
  if (preference === 'left' || preference === 'right' || preference === 'bottom') {
    return preference
  }
  // Auto: short/wide windows use a side dock.
  if (height > 0 && width / height > 1.55) return 'left'
  return 'bottom'
}

/** Open a view into an empty slot, or replace the LRU non-pinned slot. */
export function openViewInSlots(
  slots: DesktopSlot[],
  view: DesktopSlotView,
  now = Date.now(),
): { slots: DesktopSlot[]; focusId: string } {
  if (slots.length < DESKTOP_MAX_SLOTS) {
    const id = `slot-${view.kind}-${now}-${Math.random().toString(36).slice(2, 7)}`
    const next: DesktopSlot = {
      id,
      view,
      pinned: view.kind === 'home',
      lastFocusedAt: now,
    }
    return { slots: [...slots, next], focusId: id }
  }
  let lruIdx = -1
  let lruAt = Number.POSITIVE_INFINITY
  for (let i = 0; i < slots.length; i++) {
    const s = slots[i]!
    if (s.pinned) continue
    if (s.lastFocusedAt < lruAt) {
      lruAt = s.lastFocusedAt
      lruIdx = i
    }
  }
  if (lruIdx < 0) {
    // All pinned — navigate the focused/home slot in place.
    const homeIdx = slots.findIndex((s) => s.view.kind === 'home')
    const idx = homeIdx >= 0 ? homeIdx : 0
    const copy = slots.slice()
    const cur = copy[idx]!
    copy[idx] = { ...cur, view, lastFocusedAt: now }
    return { slots: copy, focusId: cur.id }
  }
  const copy = slots.slice()
  const cur = copy[lruIdx]!
  copy[lruIdx] = {
    ...cur,
    view,
    pinned: view.kind === 'home',
    lastFocusedAt: now,
  }
  return { slots: copy, focusId: cur.id }
}

/**
 * Open or focus a light-app run slot. Shell kinds must not use this path —
 * they stay full-page via compositor shell mode.
 */
export function openRunInSlots(
  slots: DesktopSlot[],
  appId: string,
  now = Date.now(),
): { slots: DesktopSlot[]; focusId: string } {
  const existing = slots.find(
    (s) => s.view.kind === 'run' && s.view.appId === appId,
  )
  if (existing) {
    return {
      slots: touchSlotFocus(slots, existing.id, now),
      focusId: existing.id,
    }
  }
  return openViewInSlots(slots, { kind: 'run', appId }, now)
}

export function touchSlotFocus(
  slots: DesktopSlot[],
  focusId: string,
  now = Date.now(),
): DesktopSlot[] {
  return slots.map((s) =>
    s.id === focusId ? { ...s, lastFocusedAt: now } : s,
  )
}

export function navigateFocusedSlot(
  slots: DesktopSlot[],
  focusId: string,
  view: DesktopSlotView,
  now = Date.now(),
): DesktopSlot[] {
  return slots.map((s) =>
    s.id === focusId ? { ...s, view, lastFocusedAt: now } : s,
  )
}

/** Keep a phone frame inside the stage. */
export function clampDesktopFrame(
  frame: DesktopPhoneFrame,
  stageW: number,
  stageH: number,
): DesktopPhoneFrame {
  const w = Math.max(1, Math.min(frame.w, Math.max(1, stageW)))
  const h = Math.max(1, Math.min(frame.h, Math.max(1, stageH)))
  const maxX = Math.max(0, stageW - w)
  const maxY = Math.max(0, stageH - h)
  return {
    ...frame,
    w,
    h,
    x: Math.min(Math.max(0, frame.x), maxX),
    y: Math.min(Math.max(0, frame.y), maxY),
  }
}

/**
 * Pick cols/rows and phone size that maximizes area while keeping 390:844.
 */
export function pickDesktopPhoneLayout(
  n: number,
  stageW: number,
  stageH: number,
  gap = DESKTOP_LAYOUT_GAP,
): DesktopPhoneLayoutPick {
  const count = Math.max(0, Math.floor(n))
  if (count === 0 || stageW <= 0 || stageH <= 0) {
    return { cols: 1, rows: 1, phoneW: 0, phoneH: 0 }
  }
  let best: DesktopPhoneLayoutPick = {
    cols: 1,
    rows: count,
    phoneW: 0,
    phoneH: 0,
  }
  for (let cols = 1; cols <= count; cols++) {
    const rows = Math.ceil(count / cols)
    const cellW = (stageW - gap * (cols - 1)) / cols
    const cellH = (stageH - gap * (rows - 1)) / rows
    if (cellW <= 0 || cellH <= 0) continue
    const phoneW = Math.min(cellW, cellH * DESKTOP_PHONE_ASPECT)
    const phoneH = phoneW / DESKTOP_PHONE_ASPECT
    if (phoneW * phoneH > best.phoneW * best.phoneH) {
      best = { cols, rows, phoneW, phoneH }
    }
  }
  return best
}

function gridOrigin(
  n: number,
  cols: number,
  phoneW: number,
  phoneH: number,
  stageW: number,
  stageH: number,
  gap: number,
): { originX: number; originY: number } {
  const usedCols = Math.min(cols, n)
  const usedRows = Math.ceil(n / cols)
  const gridW = usedCols * phoneW + gap * Math.max(0, usedCols - 1)
  const gridH = usedRows * phoneH + gap * Math.max(0, usedRows - 1)
  return {
    originX: Math.max(0, (stageW - gridW) / 2),
    originY: Math.max(0, (stageH - gridH) / 2),
  }
}

function frameAtIndex(
  index: number,
  cols: number,
  phoneW: number,
  phoneH: number,
  originX: number,
  originY: number,
  gap: number,
  manual: boolean,
): DesktopPhoneFrame {
  const col = index % cols
  const row = Math.floor(index / cols)
  return {
    x: originX + col * (phoneW + gap),
    y: originY + row * (phoneH + gap),
    w: phoneW,
    h: phoneH,
    manual,
  }
}

/**
 * Full auto layout: every slot gets a fresh non-manual frame.
 */
export function autoLayoutDesktopFrames(
  slots: DesktopSlot[],
  stageW: number,
  stageH: number,
  gap = DESKTOP_LAYOUT_GAP,
): DesktopSlot[] {
  const n = slots.length
  const pick = pickDesktopPhoneLayout(n, stageW, stageH, gap)
  const { originX, originY } = gridOrigin(
    n,
    pick.cols,
    pick.phoneW,
    pick.phoneH,
    stageW,
    stageH,
    gap,
  )
  return slots.map((slot, i) => ({
    ...slot,
    frame: clampDesktopFrame(
      frameAtIndex(
        i,
        pick.cols,
        pick.phoneW,
        pick.phoneH,
        originX,
        originY,
        gap,
        false,
      ),
      stageW,
      stageH,
    ),
  }))
}

/**
 * Keep manual frames; place missing / non-manual slots into a packed grid
 * that avoids overlapping retained manual rects when possible.
 */
export function reconcileDesktopFrames(
  slots: DesktopSlot[],
  stageW: number,
  stageH: number,
  gap = DESKTOP_LAYOUT_GAP,
): DesktopSlot[] {
  if (slots.length === 0) return slots
  const allAuto = slots.every((s) => !s.frame?.manual)
  if (allAuto) return autoLayoutDesktopFrames(slots, stageW, stageH, gap)

  const n = slots.length
  const pick = pickDesktopPhoneLayout(n, stageW, stageH, gap)
  const { originX, originY } = gridOrigin(
    n,
    pick.cols,
    pick.phoneW,
    pick.phoneH,
    stageW,
    stageH,
    gap,
  )

  // Manual frames keep their size; only clamp into the stage.
  const reserved = slots
    .filter((s) => s.frame?.manual)
    .map((s) => clampDesktopFrame(s.frame!, stageW, stageH))

  const used = new Set<number>()
  const result: DesktopSlot[] = slots.map((slot) => {
    if (slot.frame?.manual) {
      return {
        ...slot,
        frame: clampDesktopFrame(slot.frame, stageW, stageH),
      }
    }
    return slot
  })

  for (let i = 0; i < result.length; i++) {
    const slot = result[i]!
    if (slot.frame?.manual) continue
    let placed: DesktopPhoneFrame | null = null
    for (let idx = 0; idx < n; idx++) {
      if (used.has(idx)) continue
      const candidate = clampDesktopFrame(
        frameAtIndex(
          idx,
          pick.cols,
          pick.phoneW,
          pick.phoneH,
          originX,
          originY,
          gap,
          false,
        ),
        stageW,
        stageH,
      )
      if (!overlapsAny(candidate, reserved, gap)) {
        used.add(idx)
        placed = candidate
        break
      }
    }
    if (!placed) {
      // Fall back to first free grid index even if near a manual frame.
      for (let idx = 0; idx < n; idx++) {
        if (used.has(idx)) continue
        used.add(idx)
        placed = clampDesktopFrame(
          frameAtIndex(
            idx,
            pick.cols,
            pick.phoneW,
            pick.phoneH,
            originX,
            originY,
            gap,
            false,
          ),
          stageW,
          stageH,
        )
        break
      }
    }
    result[i] = {
      ...slot,
      frame: placed ?? {
        x: 0,
        y: 0,
        w: pick.phoneW,
        h: pick.phoneH,
        manual: false,
      },
    }
    if (placed) reserved.push(placed)
  }
  return result
}

function overlapsAny(
  frame: DesktopPhoneFrame,
  others: DesktopPhoneFrame[],
  gap: number,
): boolean {
  for (const o of others) {
    if (
      frame.x < o.x + o.w + gap &&
      frame.x + frame.w + gap > o.x &&
      frame.y < o.y + o.h + gap &&
      frame.y + frame.h + gap > o.y
    ) {
      return true
    }
  }
  return false
}

/**
 * On stage resize: if every frame is auto, re-pack; otherwise scale manual
 * positions and clamp, then reconcile sizes for non-manual slots.
 */
export function scaleDesktopFramesOnResize(
  slots: DesktopSlot[],
  oldW: number,
  oldH: number,
  newW: number,
  newH: number,
  gap = DESKTOP_LAYOUT_GAP,
): DesktopSlot[] {
  if (slots.length === 0) return slots
  if (newW <= 0 || newH <= 0) return slots
  const allAuto = slots.every((s) => !s.frame?.manual)
  if (allAuto || oldW <= 0 || oldH <= 0) {
    return autoLayoutDesktopFrames(slots, newW, newH, gap)
  }
  const sx = newW / oldW
  const sy = newH / oldH
  // Uniform scale so phone aspect stays; prefer the smaller scale to fit.
  const s = Math.min(sx, sy)
  const scaled = slots.map((slot) => {
    if (!slot.frame) return slot
    if (!slot.frame.manual) return { ...slot, frame: undefined }
    return {
      ...slot,
      frame: clampDesktopFrame(
        {
          x: slot.frame.x * sx,
          y: slot.frame.y * sy,
          w: slot.frame.w * s,
          h: slot.frame.h * s,
          manual: true,
        },
        newW,
        newH,
      ),
    }
  })
  return reconcileDesktopFrames(scaled, newW, newH, gap)
}

export function moveDesktopSlotFrame(
  slots: DesktopSlot[],
  slotId: string,
  x: number,
  y: number,
  stageW: number,
  stageH: number,
): DesktopSlot[] {
  return slots.map((s) => {
    if (s.id !== slotId || !s.frame) return s
    return {
      ...s,
      frame: clampDesktopFrame(
        { ...s.frame, x, y, manual: true },
        stageW,
        stageH,
      ),
    }
  })
}

export function desktopLayoutMode(
  slots: DesktopSlot[],
): 'auto' | 'mixed' {
  return slots.some((s) => s.frame?.manual) ? 'mixed' : 'auto'
}

/** Remove a phone slot; focus the most recently used remaining run (or none). */
export function closeDesktopSlot(
  slots: DesktopSlot[],
  slotId: string,
  stageW: number,
  stageH: number,
  gap = DESKTOP_LAYOUT_GAP,
): { slots: DesktopSlot[]; focusId: string } {
  const next = slots.filter((s) => s.id !== slotId)
  if (next.length === 0) return { slots: [], focusId: '' }
  let best = next[0]!
  for (let i = 1; i < next.length; i++) {
    const s = next[i]!
    if (s.lastFocusedAt > best.lastFocusedAt) best = s
  }
  const placed =
    stageW > 0 && stageH > 0
      ? reconcileDesktopFrames(next, stageW, stageH, gap)
      : next
  return { slots: placed, focusId: best.id }
}

/** Largest phone that fits the stage at 390:844. */
export function maxFitDesktopPhoneFrame(
  stageW: number,
  stageH: number,
  inset = 12,
): DesktopPhoneFrame {
  const maxW = Math.max(1, stageW - inset * 2)
  const maxH = Math.max(1, stageH - inset * 2)
  const phoneW = Math.min(maxW, maxH * DESKTOP_PHONE_ASPECT)
  const phoneH = phoneW / DESKTOP_PHONE_ASPECT
  return clampDesktopFrame(
    {
      x: (stageW - phoneW) / 2,
      y: (stageH - phoneH) / 2,
      w: phoneW,
      h: phoneH,
      manual: true,
    },
    stageW,
    stageH,
  )
}

export function isDesktopFrameZoomed(
  frame: DesktopPhoneFrame,
  stageW: number,
  stageH: number,
): boolean {
  const max = maxFitDesktopPhoneFrame(stageW, stageH)
  return frame.w >= max.w * 0.92 && frame.h >= max.h * 0.92
}

/** Toggle between stage-filling zoom and a mid-size phone (manual). */
export function toggleZoomDesktopFrame(
  frame: DesktopPhoneFrame,
  stageW: number,
  stageH: number,
): DesktopPhoneFrame {
  if (isDesktopFrameZoomed(frame, stageW, stageH)) {
    const max = maxFitDesktopPhoneFrame(stageW, stageH)
    const phoneW = Math.min(DESKTOP_PHONE_W, max.w * 0.55)
    const phoneH = phoneW / DESKTOP_PHONE_ASPECT
    return clampDesktopFrame(
      {
        x: (stageW - phoneW) / 2,
        y: (stageH - phoneH) / 2,
        w: phoneW,
        h: phoneH,
        manual: true,
      },
      stageW,
      stageH,
    )
  }
  return maxFitDesktopPhoneFrame(stageW, stageH)
}
