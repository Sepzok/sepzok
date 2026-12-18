/** True when Enter should submit a field, not confirm an IME candidate. */
export function isFieldSubmitEnter(event: {
  key: string
  keyCode?: number
  isComposing?: boolean
  nativeEvent?: { isComposing?: boolean; keyCode?: number }
}): boolean {
  if (event.key !== 'Enter') return false
  if (event.isComposing || event.nativeEvent?.isComposing) return false
  const keyCode = event.keyCode ?? event.nativeEvent?.keyCode
  if (keyCode === 229) return false
  return true
}
