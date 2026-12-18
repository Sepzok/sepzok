/**
 * Catalog mutations that already call refreshApps clear this.
 * goHome from dock launcher pages skips list_apps when clean.
 */

let dirty = false

export function markHostCatalogDirty(): void {
  dirty = true
}

export function clearHostCatalogDirty(): void {
  dirty = false
}

export function peekHostCatalogDirty(): boolean {
  return dirty
}

/** True if a refresh is still owed; clears the flag. */
export function consumeHostCatalogDirty(): boolean {
  const was = dirty
  dirty = false
  return was
}

export function resetHostCatalogDirtyForTests(): void {
  dirty = false
}
