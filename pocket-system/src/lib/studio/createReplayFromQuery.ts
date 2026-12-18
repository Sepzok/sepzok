const CREATE_REPLAY_QUERY = 'pocket-create-replay'

const KNOWN_CREATE_REPLAY_IDS = new Set([
  'expense-v1',
  'remix-v1',
  'voxel-v1',
  'action-provide-v1',
  'action-invoke-v1',
])

function readCreateReplayQuery(
  search = typeof location !== 'undefined' ? location.search : '',
): string | null {
  const raw = new URLSearchParams(
    search.startsWith('?') ? search : `?${search}`,
  ).get(CREATE_REPLAY_QUERY)
  const id = raw?.trim() ?? ''
  return id && KNOWN_CREATE_REPLAY_IDS.has(id) ? id : null
}

/** DEV query only. Heavy replay module loads only when the query matches. */
export function startCreateReplayFromQuery(opts?: {
  search?: string
  dev?: boolean
}): void {
  const dev =
    opts?.dev ??
    (typeof import.meta !== 'undefined' && import.meta.env?.DEV === true)
  if (!dev) return
  const id = readCreateReplayQuery(opts?.search)
  if (!id) return
  void import('./createReplay.ts').then((m) => {
    m.startCreateReplayFromQuery(opts)
  })
}