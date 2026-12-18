export function renderAdsCnPod(configurations) {
  if (configurations.length) throw new Error('Unexpected native dependencies for open channels')
  return ''
}

export function renderNativePods(text, configurations) {
  renderAdsCnPod(configurations)
  return text
}
