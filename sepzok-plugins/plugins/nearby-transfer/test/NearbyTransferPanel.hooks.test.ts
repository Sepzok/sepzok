import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, it } from 'node:test'

const here = dirname(fileURLToPath(import.meta.url))
const src = readFileSync(join(here, '../web/NearbyTransferPanel.tsx'), 'utf8')

function lastHookIndex(text: string): number {
  return Math.max(
    text.lastIndexOf('useEffect('),
    text.lastIndexOf('useMemo('),
    text.lastIndexOf('useState<'),
    text.lastIndexOf('useState('),
    text.lastIndexOf('useRef('),
    text.lastIndexOf('useRef<'),
    text.lastIndexOf('useCallback('),
    text.lastIndexOf('useT('),
  )
}

describe('NearbyTransferPanel hooks', () => {
  it('keeps every hook before available early returns', () => {
    const lastHook = lastHookIndex(src)
    const earlyFalse = src.indexOf('if (available === false)')
    const earlyNull = src.indexOf('if (available === null)')
    assert.ok(lastHook >= 0, 'expected hooks')
    assert.ok(earlyFalse >= 0, 'expected available === false return')
    assert.ok(earlyNull >= 0, 'expected available === null return')
    assert.ok(
      lastHook < earlyFalse,
      'hooks must run before if (available === false)',
    )
    assert.ok(
      lastHook < earlyNull,
      'hooks must run before if (available === null)',
    )
    assert.match(src, /consumeNearbyReceiveIntent/)
    assert.match(src, /beginReceiveWithTextRef/)
    assert.match(src, /AppPickOverlay/)
    assert.match(src, /settings\.nearby\.send\.app/)
    assert.doesNotMatch(src, /businessApps\.map/)
    assert.doesNotMatch(src, /pickCatalog\.map\(\(app\) => \(\s*<SettingsActionRow/)
  })

  it('flattens send/receive/peers into settings rows', () => {
    assert.match(src, /SettingsGroup/)
    assert.match(src, /SettingsActionRow/)
    assert.match(src, /settings\.nearby\.send\.album/)
    assert.match(src, /settings\.nearby\.send\.files/)
    assert.match(src, /settings\.nearby\.send\.letThemChoose/)
    assert.doesNotMatch(src, /businessApps\.map/)
    assert.match(src, /settings\.nearby\.hintDev/)
    assert.match(src, /dev-host/)
    assert.match(src, /settings\.nearby\.pick\.theirApps/)
    assert.match(src, /settings\.nearby\.receive/)
    assert.match(src, /devHost \? null : peerList/)
    assert.doesNotMatch(src, /devHost \? null : \(\s*<>/)
    assert.doesNotMatch(src, /货架/)
    assert.doesNotMatch(src, /shelf/i)
    assert.match(src, /className="settings-stack share-panel-body"/)
    assert.doesNotMatch(src, /ActionMenu/)
    assert.doesNotMatch(src, /nearby-peer-list/)
  })

  it('does not add a hook after the available early returns', () => {
    const early = src.indexOf('if (available === false)')
    const after = src.slice(early)
    assert.doesNotMatch(after, /\buse(Effect|Memo|State|Ref|Callback|T)\s*[<(]/)
  })
})