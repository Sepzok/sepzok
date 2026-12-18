/** Plugin-registered full-screen host views (not in the core AppView union). */

const registered = new Set<string>()

export function registerHostPluginViewId(id: string): () => void {
  registered.add(id)
  return () => {
    registered.delete(id)
  }
}

export function isHostPluginView(view: string): boolean {
  return registered.has(view)
}

export function isRegisteredHostPluginView(view: string): view is string {
  return registered.has(view)
}