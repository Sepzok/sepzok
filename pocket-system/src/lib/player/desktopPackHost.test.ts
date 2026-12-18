import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { afterEach, describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import {
  isDesktopPackApkReady,
  probeDesktopPackApkHost,
  resetDesktopPackApkHostForTests,
} from './desktopPackHost.ts'

const here = dirname(fileURLToPath(import.meta.url))

afterEach(() => {
  resetDesktopPackApkHostForTests()
})

describe('desktop pack apk host wiring', () => {
  it('stays off without a probe', () => {
    assert.equal(isDesktopPackApkReady(), false)
  })

  it('probes the pack-installer ok path and requires template plus signer', () => {
    const host = readFileSync(join(here, 'desktopPackHost.ts'), 'utf8')
    const pack = readFileSync(join(here, 'packApk.ts'), 'utf8')
    assert.match(host, /\/__sepzok\/pack-installer\/ok/)
    assert.match(host, /hasTemplate/)
    assert.match(host, /hasSigner/)
    assert.match(pack, /isDesktopPackApkReady/)
    assert.match(pack, /\/__sepzok\/pack-installer\/local\//)
    const vite = readFileSync(join(here, '../../../vite.config.ts'), 'utf8')
    assert.match(vite, /packApkDesktopPlugin/)
    assert.match(vite, /\/\^\\\/__sepzok/)
    assert.doesNotMatch(pack, /iconPngs\.get\(192\)/)
  })

  it('desktop modal saves or shows a QR and does not offer install-here', () => {
    const modal = readFileSync(
      join(here, '../../components/PackLightAppApkModal.tsx'),
      'utf8',
    )
    assert.match(modal, /bodyDesktop/)
    assert.match(modal, /downloadPackedApk/)
    assert.match(modal, /result && !desktop/)
    assert.match(modal, /encodeJoinQrSvg\(result.installUrl\)/)
    assert.match(modal, /joinQr\.ts/)
    assert.doesNotMatch(modal, /transferBridge/)
    assert.match(modal, /onInstalled\?: \(\) => void/)
    assert.match(modal, /const \[checkin, setCheckin\] = useState\(false\)/)
    assert.match(modal, /installPackedApk\(path\)\s*setCheckin\(true\)/)
    assert.match(modal, /pack-installer-checkin-modal/)
    assert.match(modal, /library\.apps\.packApk\.checkin\.done/)
    assert.match(modal, /library\.apps\.packApk\.checkin\.retry/)
    assert.match(modal, /library\.apps\.packApk\.checkin\.later/)
    assert.doesNotMatch(
      modal,
      /installPackedApk\(result\.path\)\s*onInstalledRef\.current\?\.\(\)/,
    )
    assert.doesNotMatch(
      modal,
      /onDeliveredRef\.current\?\.\(revealed\)\s*setCheckin/,
    )
    assert.doesNotMatch(
      modal,
      /sharePackedApk\(result\.path\)\s*onInstalledRef/,
    )
    const checkinAt = modal.indexOf('if (checkin && result && !desktop)')
    const packedAt = modal.indexOf("t('library.apps.packApk.title')")
    assert.ok(checkinAt > 0 && packedAt > checkinAt)
    const checkinBlock = modal.slice(checkinAt, packedAt)
    assert.match(checkinBlock, /onInstalledRef\.current\?\.\(\)\s*onCloseRef\.current\(\)/)
    assert.doesNotMatch(checkinBlock, /chrome\.common\.cancel/)
    assert.doesNotMatch(checkinBlock, /library\.apps\.packApk\.install/)
  })

  it('probe stays false when there is no window location', async () => {
    assert.equal(await probeDesktopPackApkHost(), false)
    assert.equal(isDesktopPackApkReady(), false)
  })
})
