let pendingJoinText = ''

export function setNearbyReceiveIntent(joinText: string): void {
  pendingJoinText = String(joinText || '').trim()
}

export function consumeNearbyReceiveIntent(): string {
  const value = pendingJoinText
  pendingJoinText = ''
  return value
}
