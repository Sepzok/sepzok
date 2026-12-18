/** Last user turn actually sent to the model (not the chat bubble). */

let last = ''

export function recordLlmUserTurn(text: string): void {
  last = String(text || '')
}

export function readLlmUserTurn(): string {
  return last
}

export function resetLlmUserTurnForTests(): void {
  last = ''
}
