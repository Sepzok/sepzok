import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'

/**
 * Account-quota UI must format with formatPointCount (点 = stored ÷ 1000).
 * formatTokenCount (K/M/B) is for word tokens only — using it on quotaRemaining
 * reintroduces the settings-page "20M" vs purchase "20,000" mismatch.
 */
const root = join(dirname(fileURLToPath(import.meta.url)), '../..')

const QUOTA_DISPLAY_PATHS = [
  'src/components/PointsGateNotice.tsx',
  'src/components/online-settings/AccountSignedInPanel.tsx',
  'src/components/online-settings/PreferOfficialCloudChoice.tsx',
  'src/components/AiHubPanel.tsx',
  'src/lib/llm/cost.ts',
  'src/lib/hostAssistant/tools.ts',
] as const

describe('quota display paths use formatPointCount', () => {
  for (const rel of QUOTA_DISPLAY_PATHS) {
    it(`${rel} imports formatPointCount and does not format quota with formatTokenCount`, () => {
      const text = readFileSync(join(root, rel), 'utf8')
      assert.match(text, /formatPointCount/)
      if (rel === 'src/lib/llm/cost.ts') {
        // Token body still uses formatTokenCount; official/byok points must not.
        assert.match(text, /officialPoints[\s\S]*formatPointCount/)
        assert.match(text, /byokPoints[\s\S]*formatPointCount/)
        assert.doesNotMatch(
          text,
          /officialPoints[\s\S]{0,80}formatTokenCount|byokPoints[\s\S]{0,80}formatTokenCount/,
        )
        return
      }
      assert.doesNotMatch(text, /formatTokenCount\(/)
      if (rel === 'src/lib/hostAssistant/tools.ts') {
        // Tool JSON must not expose stored remaining/lastSpend to the model.
        assert.doesNotMatch(text, /remaining:\s*gate\.remaining/)
        assert.doesNotMatch(text, /lastSpend:\s*gate\.lastSpend/)
        assert.match(text, /remainingDisplay/)
        assert.match(text, /formatPointCount\(gate\.remaining\)/)
      }
    })
  }
})
