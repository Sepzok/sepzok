/**
 * Share-LAN modal prompt gate: auto-show once per peer origin until LAN
 * succeeds again; user-initiated actions always show.
 */
export function shouldPromptShareLanModal(args: {
  origin: string
  userInitiated: boolean
  alreadyAutoPrompted: ReadonlySet<string>
}): boolean {
  const origin = String(args.origin || '').trim()
  if (!origin) return args.userInitiated
  if (args.userInitiated) return true
  return !args.alreadyAutoPrompted.has(origin)
}
