import assert from 'node:assert/strict'
import { it } from 'node:test'
import { brainstormMixIdeaSystem, brainstormIdeaRewriteSystem } from './brainstormKeywords/core.ts'
import { discoverIdeaBatchSystem } from './discoverIdeaBatch.ts'
import { createIdeaSystemForPack } from './generateIdea.ts'
import { fuseIdeaDirections } from './ideaFusion.ts'

for (const locale of ['zh-CN', 'en'] as const) {
  it(`limits extra features across idea requests in ${locale}`, async () => {
    const systems = [
      createIdeaSystemForPack('official.app', locale),
      discoverIdeaBatchSystem(locale),
      brainstormMixIdeaSystem(locale),
      brainstormIdeaRewriteSystem(locale),
    ]
    for (const mode of ['required', 'judge'] as const) {
      await fuseIdeaDirections({
        locale, mode, title: 'List', goal: 'Pack', secondaries: ['Camping'],
        complete: async ({ messages }) => {
          systems.push(messages[0]!.content)
          return '{"fuse":false}'
        },
      })
    }
    assert.equal(systems.length, 6)
    for (const system of systems) {
      assert.match(system, locale === 'en' ? /only when explicitly listed/ : /未列出就不要依赖/)
    }
  })
}
