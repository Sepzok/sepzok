import { registerWebSearchEngine } from '../../../src/lib/webSearch/engineRegistry.ts'
import { deepseekWebSearchEngine } from './deepseek.ts'

export function registerEngine(): void {
  registerWebSearchEngine(deepseekWebSearchEngine)
}
