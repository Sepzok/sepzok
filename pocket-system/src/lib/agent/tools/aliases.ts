/** Schema name first; then names models actually send. Keep in sync with StudioAgentTools.canonicalName. */
const AGENT_TOOL_NAME_ALIASES: Record<string, string> = {
  list_platform_example: 'list_platform_examples',
  read_platform_examples: 'read_platform_example',
  http_get: 'fetch_web_page',
  fetch_url: 'fetch_web_page',
}

export function canonicalAgentToolName(name: string): string {
  return AGENT_TOOL_NAME_ALIASES[name] ?? name
}
