/**
 * View-layer command chrome: icon and enabled predicate.
 * The strip calls the predicate. It does not name a command.
 */
import type { ReactNode } from 'react'

export type CommandChrome = {
  icon?: ReactNode
  /** When omitted, the command stays enabled. */
  enabled?: () => boolean
  /** UI-only action (no companion stage). */
  onActivate?: () => void
  /** When omitted, pressed follows the open stage. */
  pressed?: () => boolean
  /**
   * Where the work stands for this step. A strip whose commands report it
   * reads as a progress bar: finished steps, the current step, steps ahead.
   */
  progress?: () => CommandProgress
}

export type CommandProgress = 'done' | 'current' | 'todo'

const chrome = new Map<string, CommandChrome>()
const listeners = new Set<() => void>()
let revision = 0

function notify(): void {
  revision += 1
  for (const fn of listeners) fn()
}

export function registerCommandChrome(
  commandId: string,
  next: CommandChrome,
): () => void {
  chrome.set(commandId, next)
  notify()
  return () => {
    if (chrome.get(commandId) === next) {
      chrome.delete(commandId)
      notify()
    }
  }
}

/** Re-read every predicate (progress changed without a registration). */
export function touchCommandChrome(): void {
  notify()
}

export function getCommandChrome(commandId: string): CommandChrome | null {
  return chrome.get(commandId) ?? null
}

export function getCommandChromeRevision(): number {
  return revision
}

export function subscribeCommandChrome(fn: () => void): () => void {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

export function resetCommandChromeForTests(): void {
  chrome.clear()
  revision += 1
}
