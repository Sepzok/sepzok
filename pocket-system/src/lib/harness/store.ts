import { getPocketDb } from '../db'
import type { HarnessChatSession, HarnessRule } from './types'

async function extrasTree() {
  const { durableTreeIfReady } = await import('../durableStore/runtime.ts')
  return durableTreeIfReady(true)
}

export async function putHarnessSession(
  session: HarnessChatSession,
): Promise<void> {
  const tree = await extrasTree()
  if (tree) {
    await tree.putSession(session)
    return
  }
  const db = await getPocketDb()
  await db.put('chatSessions', session)
}

export async function getHarnessSession(
  id: string,
): Promise<HarnessChatSession | undefined> {
  const tree = await extrasTree()
  if (tree) return tree.getSession(id)
  const db = await getPocketDb()
  return db.get('chatSessions', id)
}

export async function listHarnessSessions(): Promise<HarnessChatSession[]> {
  const tree = await extrasTree()
  if (tree) return tree.listSessions()
  const db = await getPocketDb()
  const all = await db.getAllFromIndex('chatSessions', 'by-updated')
  return all.reverse()
}

export async function deleteHarnessSession(id: string): Promise<void> {
  const { deleteLlmTraceSidecar } = await import('../llm/agentEventLog.ts')
  const tree = await extrasTree()
  if (tree) {
    await tree.deleteSession(id)
    return
  }
  await deleteLlmTraceSidecar(id)
  const db = await getPocketDb()
  await db.delete('chatSessions', id)
}

export async function putHarnessRule(rule: HarnessRule): Promise<void> {
  const tree = await extrasTree()
  if (tree) {
    await tree.putRule(rule)
    return
  }
  const db = await getPocketDb()
  await db.put('harnessRules', rule)
}

export async function getHarnessRule(
  id: string,
): Promise<HarnessRule | undefined> {
  const tree = await extrasTree()
  if (tree) return tree.getRule(id)
  const db = await getPocketDb()
  return db.get('harnessRules', id)
}

export async function listHarnessRules(): Promise<HarnessRule[]> {
  const tree = await extrasTree()
  if (tree) return tree.listRules()
  const db = await getPocketDb()
  const all = await db.getAllFromIndex('harnessRules', 'by-updated')
  return all.reverse()
}

export async function listEnabledHarnessRules(): Promise<HarnessRule[]> {
  const all = await listHarnessRules()
  return all.filter((r) => r.enabled)
}

export async function deleteHarnessRule(id: string): Promise<void> {
  const tree = await extrasTree()
  if (tree) {
    await tree.deleteRule(id)
    return
  }
  const db = await getPocketDb()
  await db.delete('harnessRules', id)
}

export async function replaceHarnessRules(rules: HarnessRule[]): Promise<void> {
  const tree = await extrasTree()
  if (tree) {
    await tree.replaceRules(rules)
    return
  }
  const db = await getPocketDb()
  const tx = db.transaction('harnessRules', 'readwrite')
  await tx.store.clear()
  for (const rule of rules) {
    await tx.store.put(rule)
  }
  await tx.done
}
