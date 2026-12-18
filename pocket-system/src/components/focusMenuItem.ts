export function focusMenuItem(menu: HTMLElement, key: string) {
  const items = Array.from(
    menu.querySelectorAll<HTMLButtonElement>('[role="menuitem"]:enabled'),
  )
  const current = items.findIndex((item) => item === document.activeElement)
  const last = items.length - 1
  let next = 0
  if (key === 'End') next = last
  if (key === 'ArrowUp') next = current <= 0 ? last : current - 1
  if (key === 'ArrowDown') next = current === last ? 0 : current + 1
  items[next]?.focus()
}
