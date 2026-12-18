/** BYOK connection draft (name / service address / key) against the saved values. */

export type ConnectionFields = {
  name: string
  baseUrl: string
  apiKey: string
}

/**
 * Dirty when any field differs after trimming. The key is compared only for
 * change; callers must not echo it into the DOM or logs.
 */
export function connectionDraftDirty(
  draft: ConnectionFields,
  saved: ConnectionFields,
): boolean {
  return (
    draft.name.trim() !== saved.name.trim() ||
    draft.baseUrl.trim() !== saved.baseUrl.trim() ||
    draft.apiKey.trim() !== saved.apiKey.trim()
  )
}

/** True when the stored connection equals the draft exactly (save verified). */
export function connectionMatchesStored(
  draft: ConnectionFields,
  stored: ConnectionFields | null | undefined,
): boolean {
  return (
    stored !== null &&
    stored !== undefined &&
    draft.name === stored.name &&
    draft.baseUrl === stored.baseUrl &&
    draft.apiKey === stored.apiKey
  )
}
