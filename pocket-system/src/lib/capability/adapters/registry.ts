import { INVOKE_STYLE_IDS, type InvokeStyleId } from '../types.ts'

export interface InvokeStyleContract {
  id: InvokeStyleId
  role: string
  /** Implementations that must stay aligned. */
  surfaces: Array<'node' | 'kotlin' | 'swift'>
}

export const INVOKE_STYLE_CONTRACT: InvokeStyleContract[] = [
  {
    id: 'openai_chat',
    role: 'Chat-completions body shaping',
    surfaces: ['node', 'kotlin', 'swift'],
  },
  {
    id: 'anthropic_messages',
    role: 'Messages API body shaping (chat-completions-shaped input → messages wire)',
    surfaces: ['node', 'kotlin', 'swift'],
  },
  {
    id: 'json_body',
    role: 'Plain JSON POST from body or lifted top-level fields',
    surfaces: ['node', 'kotlin', 'swift'],
  },
  {
    id: 'mcp_tools_call',
    role: 'MCP tools/call (connection.type=mcp)',
    surfaces: ['node', 'kotlin', 'swift'],
  },
  {
    id: 'json_map',
    role: 'Declarative field rename; no community JS',
    surfaces: ['node', 'kotlin', 'swift'],
  },
]

export function isKnownInvokeStyle(id: string): id is InvokeStyleId {
  return (INVOKE_STYLE_IDS as readonly string[]).includes(id)
}
